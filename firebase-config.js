"use strict";

/*
  SHARED FIREBASE CONFIGURATION
  Imported across index.html, newadmin.html, system.html, and dev.html.
  A Firebase web API key is not a password. Database Security Rules and
  Firebase Authentication must be configured correctly in the Firebase Console.
*/
const firebaseConfig = {
  apiKey: "AIzaSyA2paUzz5cVQWEN8tmYLcOWpOaiXiuEfDA",
  authDomain: "class-scheduler-webapp.firebaseapp.com",
  databaseURL: "https://class-scheduler-webapp-default-rtdb.firebaseio.com",
  projectId: "class-scheduler-webapp",
  storageBucket: "class-scheduler-webapp.firebasestorage.app",
  messagingSenderId: "1054299020306",
  appId: "1:1054299020306:web:36515c6a0ddf0f585ecccb",
  measurementId: "G-Q6DW3FX579"
};

// Default Seed Roster Data (Used as fallback or initial seed for Firebase config/teachers & config/sections)
const DEFAULT_FACULTY_TEACHERS = [
  "LAPIZ", "AGUIRRE", "SANCHEZ", "RECILLA", "GALLARDO", "A. NACORDA", 
  "CABILAN", "CABADING", "MONLEON", "VIVAS", "C. REYES", "PIAMONTE", 
  "MIRANDA", "M. TORREFRANCA", "OLIVA", "ENTERO", "TUMULAK", "PELIGRO", 
  "CORDOVA", "MORI", "TOPIA", "NAILON", "DAGATAN", "MONTES", "BAYATO", 
  "CARTUCIANO", "NOBE", "A. F. GALLARDO", "R. Q. REYES", "SINADJAN", 
  "DEGULACION", "GENTALLAN", "VILLAPANA", "JIMENEZ", "B. NACORDA"
];

const DEFAULT_SCHOOL_SECTIONS = [
  { name: "ARTS & DESIGN", track: "ACADEMIC" },
  { name: "ABM 1", track: "ACADEMIC" },
  { name: "ABM 2", track: "ACADEMIC" },
  { name: "ABM 3", track: "ACADEMIC" },
  { name: "GAS 1", track: "ACADEMIC" },
  { name: "HUMSS 1", track: "ACADEMIC" },
  { name: "HUMSS 2", track: "ACADEMIC" },
  { name: "HUMSS 3", track: "ACADEMIC" },
  { name: "HUMSS 4", track: "ACADEMIC" },
  { name: "HUMSS 5", track: "ACADEMIC" },
  { name: "STEM 1", track: "ACADEMIC" },
  { name: "STEM 2", track: "ACADEMIC" },
  { name: "STEM 3", track: "ACADEMIC" },
  { name: "HE 1", track: "TVL" },
  { name: "HE 2", track: "TVL" },
  { name: "HEI 1", track: "TVL" },
  { name: "HEI 2", track: "TVL" },
  { name: "HI 1", track: "TVL" },
  { name: "HI 2", track: "TVL" },
  { name: "HI 3", track: "TVL" },
  { name: "HI 4", track: "TVL" }
];