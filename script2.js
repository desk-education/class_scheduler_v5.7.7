"use strict";

    /*
      FIREBASE CONFIGURATION
      Loaded from shared firebase-config.js.
      A Firebase web API key is not a password. Database Security Rules and
      Firebase Authentication must be configured correctly in the Firebase Console.
    */

    const BRANDING_KEY = "classSchedulerLoginBrandingV1";
    const ACCESS_CODE_KEY = "dev_teacher_access_code";
    const NEXT_PAGE = "system.html";

    // Dynamic Faculty Roster (Populated from Firebase config/teachers with fallback to DEFAULT_FACULTY_TEACHERS)
    let FACULTY_TEACHERS = typeof DEFAULT_FACULTY_TEACHERS !== "undefined"
      ? [...DEFAULT_FACULTY_TEACHERS]
      : [];

    // Dynamic Teacher Registration Access Code (Synced from Firebase config/teacherAccessCode)
    let activeCloudAccessCode = localStorage.getItem(ACCESS_CODE_KEY) || "TEACHER2026";

    const loginForm = document.getElementById("loginForm");
    const teacherForm = document.getElementById("teacherForm");
    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const loginButton = document.getElementById("loginButton");
    const createAccountButton = document.getElementById("createAccountButton");
    const statusMessage = document.getElementById("statusMessage");
    const togglePasswordButton = document.getElementById("togglePassword");

    let auth = null;
    let database = null;
    let firebaseReady = false;
    let isRedirecting = false;
    let isRegisteringTeacher = false;

    function showMessage(message, type) {
      statusMessage.textContent = message;
      statusMessage.className = "message " + (type === "success" ? "success" : "error");
    }

    function clearMessage() {
      statusMessage.textContent = "";
      statusMessage.className = "message";
    }

    function setBusy(isBusy, action) {
      loginButton.disabled = isBusy;
      createAccountButton.disabled = isBusy;
      loginButton.textContent = isBusy && action === "login" ? "Signing in…" : "Log In";
      createAccountButton.textContent = isBusy && action === "create" ? "Creating account…" : "Create Account";

      const teacherLoginBtn = document.getElementById("teacherLoginButton");
      const teacherRegBtn = document.getElementById("teacherRegisterButton");
      if (teacherLoginBtn) teacherLoginBtn.disabled = isBusy;
      if (teacherRegBtn) teacherRegBtn.disabled = isBusy;
    }

    function isValidEmail(email) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    /*
      ==========================================================================
      TEACHER PORTAL & FAMILY NAME MATCHING ENGINE (FIREBASE AUTHENTICATED)
      ==========================================================================
    */
    function switchPortalMode(mode) {
      clearMessage();
      const stdTab = document.getElementById("tab-mode-standard");
      const teachTab = document.getElementById("tab-mode-teacher");

      if (mode === 'teacher') {
        stdTab.classList.remove('active');
        teachTab.classList.add('active');
        loginForm.style.display = 'none';
        teacherForm.style.display = 'block';
        document.getElementById('formDescription').textContent = "Register or sign in to your Teacher Timetable Profile.";
      } else {
        teachTab.classList.remove('active');
        stdTab.classList.add('active');
        teacherForm.style.display = 'none';
        loginForm.style.display = 'block';
        document.getElementById('formDescription').textContent = "Enter your email and password to continue.";
      }
    }

    function extractFamilyName(fullName) {
      if (!fullName) return "";
      const parts = fullName.trim().split(/\s+/);
      return parts[parts.length - 1].toUpperCase();
    }

    function findMatchingFacultyProfile(familyName) {
      const cleanTarget = familyName.toUpperCase();
      return FACULTY_TEACHERS.find(t => t.toUpperCase() === cleanTarget || cleanTarget.endsWith(t.toUpperCase())) || familyName;
    }

    function livePreviewTeacherMatch() {
      const name = document.getElementById("teacherFullname").value;
      const extracted = extractFamilyName(name);
      const matched = findMatchingFacultyProfile(extracted);
      const previewSpan = document.getElementById("teacher-preview-name");

      if (extracted) {
        previewSpan.textContent = extracted + " (Matched Timetable Profile: " + matched + ")";
      } else {
        previewSpan.textContent = "---";
      }
    }

    async function fetchLatestDeveloperTeacherAccessCode() {
      if (database) {
        try {
          const snapshot = await database.ref("config/teacherAccessCode").once("value");
          const cloudCode = snapshot.val();
          if (cloudCode && String(cloudCode).trim()) {
            activeCloudAccessCode = String(cloudCode).trim();
            localStorage.setItem(ACCESS_CODE_KEY, activeCloudAccessCode);
          }
        } catch (err) {
          console.warn("Could not fetch live config/teacherAccessCode from Firebase:", err);
        }
      }
      return activeCloudAccessCode;
    }

    async function saveTeacherProfile(user, metadata) {
      if (!database || !user) return;
      const profileRef = database.ref("users/" + user.uid + "/profile");
      await profileRef.update({
        email: metadata.email,
        fullName: metadata.fullName,
        familyName: metadata.familyName,
        matchedTeacher: metadata.matchedTeacher,
        role: "teacher",
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
    }

    async function handleTeacherRegisterAction() {
      clearMessage();

      if (!firebaseReady || !auth) {
        showMessage("Firebase is not ready. Check the Firebase configuration and network connection.", "error");
        return;
      }

      const accessCodeField = document.getElementById("field-teacher-access-code");
      
      if (!isRegisteringTeacher) {
        // Toggle view to display access code field and registration interface
        isRegisteringTeacher = true;
        accessCodeField.style.display = "block";
        document.getElementById("teacherRegisterButton").textContent = "Submit Registration & Verify Access Code";
        showMessage("Enter the Teacher Registration Access Code generated in the Developer Console to complete registration.", "success");
        return;
      }

      const accessCodeInput = document.getElementById("teacherAccessCode").value.trim();
      const validCode = await fetchLatestDeveloperTeacherAccessCode();

      // Feature: Cloud-synced access code enforcement logic
      if (accessCodeInput !== validCode) {
        showMessage("Invalid Registration Access Code! Please request the access code generated in Developer Console.", "error");
        return;
      }

      const fullName = document.getElementById("teacherFullname").value.trim();
      const email = document.getElementById("teacherEmail").value.trim().toLowerCase();
      const password = document.getElementById("teacherPassword").value;

      if (!fullName) {
        showMessage("Please enter your Full Name.", "error");
        return;
      }
      if (!isValidEmail(email)) {
        showMessage("Please enter a valid teacher email address.", "error");
        return;
      }
      if (password.length < 6) {
        showMessage("Password must be at least 6 characters long.", "error");
        return;
      }

      const extracted = extractFamilyName(fullName);
      const matched = findMatchingFacultyProfile(extracted);

      setBusy(true, "teacher-register");
      try {
        // Create account securely via Firebase Authentication (no plaintext password stored in RTDB or localStorage)
        const credential = await auth.createUserWithEmailAndPassword(email, password);
        const user = credential.user;

        // Store only non-sensitive metadata under users/{uid}/profile
        await saveTeacherProfile(user, {
          email: email,
          fullName: fullName,
          familyName: extracted,
          matchedTeacher: matched
        });

        sessionStorage.setItem("user_role", "teacher");
        sessionStorage.setItem("active_teacher_name", fullName);
        sessionStorage.setItem("active_teacher_matched", matched);
        sessionStorage.setItem("user_authenticated", "true");

        showMessage("Teacher account registered! Redirecting to your personal schedule…", "success");
        setTimeout(() => { redirectToApp(); }, 1000);
      } catch (error) {
        showMessage(friendlyAuthError(error, true), "error");
        setBusy(false);
      }
    }

    async function handleTeacherLoginAction() {
      clearMessage();

      if (!firebaseReady || !auth) {
        showMessage("Firebase is not ready. Check the Firebase configuration and network connection.", "error");
        return;
      }

      const email = document.getElementById("teacherEmail").value.trim().toLowerCase();
      const password = document.getElementById("teacherPassword").value;

      if (!isValidEmail(email) || !password) {
        showMessage("Please enter your teacher email and password.", "error");
        return;
      }

      setBusy(true, "teacher-login");
      try {
        const credential = await auth.signInWithEmailAndPassword(email, password);
        const user = credential.user;

        let fullName = document.getElementById("teacherFullname").value.trim();
        let matchedTeacher = "";

        if (database && user) {
          const profileSnap = await database.ref("users/" + user.uid + "/profile").once("value");
          const profile = profileSnap.val();
          if (profile) {
            fullName = profile.fullName || fullName || email;
            matchedTeacher = profile.matchedTeacher || findMatchingFacultyProfile(extractFamilyName(fullName));
          }
        }

        if (!fullName) fullName = email;
        if (!matchedTeacher) {
          matchedTeacher = findMatchingFacultyProfile(extractFamilyName(fullName));
        }

        // Ensure teacher profile metadata exists under users/{uid}/profile
        await saveTeacherProfile(user, {
          email: email,
          fullName: fullName,
          familyName: extractFamilyName(fullName),
          matchedTeacher: matchedTeacher
        });

        sessionStorage.setItem("user_role", "teacher");
        sessionStorage.setItem("active_teacher_name", fullName);
        sessionStorage.setItem("active_teacher_matched", matchedTeacher);
        sessionStorage.setItem("user_authenticated", "true");

        showMessage("Welcome back, " + fullName + "! Redirecting to timetable…", "success");
        setTimeout(() => { redirectToApp(); }, 800);
      } catch (error) {
        showMessage(friendlyAuthError(error, false), "error");
        setBusy(false);
      }
    }

    function friendlyAuthError(error, isCreating) {
      const code = error && error.code ? error.code : "";
      if (code === "auth/invalid-credential" ||
          code === "auth/wrong-password" ||
          code === "auth/user-not-found" ||
          code === "auth/invalid-email") {
        return "Incorrect email or password. Please try again.";
      }
      if (code === "auth/email-already-in-use") {
        return "An account with that email already exists. Please log in instead.";
      }
      if (code === "auth/weak-password") {
        return "Please use a password with at least 6 characters.";
      }
      if (code === "auth/operation-not-allowed") {
        return "Email/Password sign-in is not enabled in Firebase Authentication.";
      }
      if (code === "auth/network-request-failed") {
        return "Network connection failed. Check your internet connection and try again.";
      }
      if (code === "auth/too-many-requests") {
        return "Too many attempts. Please wait a while before trying again.";
      }
      if (code === "auth/invalid-api-key" || code === "auth/app-not-authorized") {
        return "Firebase configuration is incomplete or this domain is not authorized. Check the Firebase project settings.";
      }
      if (code === "PERMISSION_DENIED" || code === "database/permission-denied") {
        return "Firebase denied access to the user profile. Check the Realtime Database Security Rules.";
      }
      return isCreating
        ? "Could not create the account. Check Firebase settings and try again."
        : "Unable to sign in. Check your connection and Database settings, then try again.";
    }

    async function saveAdminProfile(user, email) {
      if (!database || !user) return;
      const profileRef = database.ref("users/" + user.uid + "/profile");
      await profileRef.update({
        email: email,
        role: "admin",
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
    }

    function redirectToApp() {
      if (isRedirecting) return;
      isRedirecting = true;
      sessionStorage.setItem("user_authenticated", "true");
      window.location.replace(NEXT_PAGE);
    }

    async function handleLogin(event) {
      event.preventDefault();
      clearMessage();

      if (!firebaseReady) {
        showMessage("Firebase is not ready. Check the Firebase configuration in index.html.", "error");
        return;
      }

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!isValidEmail(email)) {
        showMessage("Please enter a valid email address.", "error");
        emailInput.focus();
        return;
      }
      if (!password) {
        showMessage("Please enter your password.", "error");
        passwordInput.focus();
        return;
      }

      setBusy(true, "login");
      try {
        const credential = await auth.signInWithEmailAndPassword(email, password);
        const user = credential.user;

        // Verify role from Firebase Realtime Database users/{uid}/profile
        let resolvedRole = "admin";
        if (database && user) {
          const snap = await database.ref("users/" + user.uid + "/profile").once("value");
          const profile = snap.val();
          if (profile && profile.role === "teacher") {
            resolvedRole = "teacher";
            sessionStorage.setItem("active_teacher_name", profile.fullName || email);
            sessionStorage.setItem("active_teacher_matched", profile.matchedTeacher || findMatchingFacultyProfile(extractFamilyName(profile.fullName || "")));
          } else {
            sessionStorage.removeItem("active_teacher_name");
            sessionStorage.removeItem("active_teacher_matched");
            try {
              await saveAdminProfile(user, email);
            } catch (profileError) {
              console.warn("Could not update the admin profile in Realtime Database.", profileError);
            }
          }
        }

        sessionStorage.setItem("user_role", resolvedRole);
        redirectToApp();
      } catch (error) {
        showMessage(friendlyAuthError(error, false), "error");
        passwordInput.select();
        passwordInput.focus();
        setBusy(false);
      }
    }

    async function handleCreateAccount() {
      clearMessage();

      if (!firebaseReady) {
        showMessage("Firebase is not ready. Check the Firebase configuration in newadmin.html.", "error");
        return;
      }

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!isValidEmail(email)) {
        showMessage("Please enter a valid email address to create an account.", "error");
        emailInput.focus();
        return;
      }
      if (password.length < 6) {
        showMessage("Enter a password with at least 6 characters to create an account.", "error");
        passwordInput.focus();
        return;
      }

      const confirmed = window.confirm("Create a new admin account for email \"" + email + "\"? Use this only if permitted by your school.");
      if (!confirmed) return;

      setBusy(true, "create");
      try {
        const credential = await auth.createUserWithEmailAndPassword(email, password);
        try {
          await saveAdminProfile(credential.user, email);
          sessionStorage.setItem("user_role", "admin");
          showMessage("Account created successfully. Opening the scheduler…", "success");
        } catch (profileError) {
          console.warn("Account created, but the profile could not be saved to Realtime Database.", profileError);
          showMessage("Account created. Opening the scheduler…", "success");
        }
        redirectToApp();
      } catch (error) {
        showMessage(friendlyAuthError(error, true), "error");
        setBusy(false);
      }
    }

    // --- REAL-TIME BRANDING APPLICATION ENGINE ---
    function applyBranding(settings) {
      const header = (settings && settings.header) || "Grade 12 Class Scheduler";
      const subtitle = (settings && settings.subtitle) || "Secure access for authorized users";
      const logoUrl = (settings && settings.logoUrl) || "";
      const footer = (settings && settings.footer) || "Class Scheduler · Authorized access only";
      const colorPrimary = (settings && settings.colorPrimary) || "#12345a";
      const colorAccent = (settings && settings.colorAccent) || "#f4b400";

      document.getElementById("mainHeader").textContent = header;
      document.getElementById("headerSubtitle").textContent = subtitle;
      document.getElementById("siteFooter").textContent = footer;

      const siteHeader = document.getElementById("siteHeader");
      if (siteHeader) {
        siteHeader.style.backgroundColor = colorPrimary;
        siteHeader.style.borderBottomColor = colorAccent;
      }

      const logo = document.getElementById("schoolLogo");
      const fallback = document.getElementById("logoFallback");
      if (logoUrl) {
        try {
          const parsed = new URL(logoUrl, window.location.href);
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            throw new Error("Only HTTP or HTTPS logo URLs are accepted.");
          }
          logo.onload = function () {
            logo.style.display = "block";
            fallback.style.display = "none";
          };
          logo.onerror = function () {
            logo.style.display = "none";
            fallback.style.display = "inline";
          };
          logo.src = parsed.href;
          logo.alt = header + " logo";
        } catch (error) {
          logo.removeAttribute("src");
          logo.style.display = "none";
          fallback.style.display = "inline";
        }
      } else {
        logo.removeAttribute("src");
        logo.style.display = "none";
        fallback.style.display = "inline";
      }
    }

    function loadBranding() {
      let settings = null;
      try {
        settings = JSON.parse(localStorage.getItem(BRANDING_KEY) || "null");
      } catch (error) {
        console.warn("Local branding settings could not be read.", error);
      }
      applyBranding(settings);
    }

    // Real-Time Cross-Tab Event Listener for Storage Sync
    window.addEventListener("storage", function(e) {
      if (e.key === BRANDING_KEY || e.key === "dev_branding_settings") {
        loadBranding();
      }
    });

    togglePasswordButton.addEventListener("click", function () {
      const showing = passwordInput.type === "text";
      passwordInput.type = showing ? "password" : "text";
      togglePasswordButton.textContent = showing ? "Show" : "Hide";
      togglePasswordButton.setAttribute("aria-pressed", String(!showing));
    });

    const toggleTeacherPassBtn = document.getElementById("toggleTeacherPassword");
    if (toggleTeacherPassBtn) {
      toggleTeacherPassBtn.addEventListener("click", function () {
        const tPass = document.getElementById("teacherPassword");
        const showing = tPass.type === "text";
        tPass.type = showing ? "password" : "text";
        toggleTeacherPassBtn.textContent = showing ? "Show" : "Hide";
        toggleTeacherPassBtn.setAttribute("aria-pressed", String(!showing));
      });
    }

    loginForm.addEventListener("submit", handleLogin);
    createAccountButton.addEventListener("click", handleCreateAccount);

    // Initial branding load
    loadBranding();

    try {
      if (typeof firebase === "undefined" || typeof firebaseConfig === "undefined") {
        throw new Error("Firebase SDK or firebase-config.js could not be loaded.");
      }

      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      auth = firebase.auth();
      database = firebase.database();
      firebaseReady = true;

      // Clean up legacy plaintext teacher passwords from browser localStorage if present
      localStorage.removeItem("registered_teacher_accounts_v1");

      // Realtime Firebase Listener for Cloud Teacher Registration Access Code (config/teacherAccessCode)
      database.ref("config/teacherAccessCode").on("value", function(snapshot) {
        const cloudCode = snapshot.val();
        if (cloudCode && String(cloudCode).trim()) {
          activeCloudAccessCode = String(cloudCode).trim();
          localStorage.setItem(ACCESS_CODE_KEY, activeCloudAccessCode);
        }
      });

      // Realtime Firebase Listener for Dynamic Faculty Roster (config/teachers)
      database.ref('config/teachers').on('value', function(snapshot) {
        const cloudTeachers = snapshot.val();
        if (cloudTeachers && Array.isArray(cloudTeachers)) {
          FACULTY_TEACHERS = cloudTeachers;
          livePreviewTeacherMatch();
        } else if (cloudTeachers && typeof cloudTeachers === 'object') {
          FACULTY_TEACHERS = Object.values(cloudTeachers);
          livePreviewTeacherMatch();
        }
      });

      // Realtime Firebase Listener for Cloud Branding Sync
      database.ref('appBranding').on('value', function(snapshot) {
        const cloudSettings = snapshot.val();
        if (cloudSettings) {
          applyBranding(cloudSettings);
          localStorage.setItem(BRANDING_KEY, JSON.stringify(cloudSettings));
        }
      });

      // If an authenticated Firebase session already exists, restore profile metadata and redirect.
      auth.onAuthStateChanged(async function (user) {
        if (user && !isRedirecting) {
          try {
            const snap = await database.ref("users/" + user.uid + "/profile").once("value");
            const profile = snap.val();
            if (profile && profile.role === "teacher") {
              sessionStorage.setItem("user_role", "teacher");
              sessionStorage.setItem("active_teacher_name", profile.fullName || user.email);
              sessionStorage.setItem("active_teacher_matched", profile.matchedTeacher || findMatchingFacultyProfile(extractFamilyName(profile.fullName || "")));
            } else {
              sessionStorage.setItem("user_role", "admin");
              sessionStorage.removeItem("active_teacher_name");
              sessionStorage.removeItem("active_teacher_matched");
            }
          } catch (err) {
            console.warn("Could not read user profile during session check:", err);
          }
          redirectToApp();
        }
      });
    } catch (error) {
      console.error("Firebase initialization failed:", error);
      showMessage("Firebase could not initialize. Check the Firebase configuration and internet connection.", "error");
    }