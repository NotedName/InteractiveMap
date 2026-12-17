// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyA0S8qigp4zYXrq-qDNTPpv2zcTxayo_j4",
  authDomain: "capro2-daangmarian.firebaseapp.com",
  projectId: "capro2-daangmarian",
  storageBucket: "capro2-daangmarian.firebasestorage.app",
  messagingSenderId: "575839664412",
  appId: "1:575839664412:web:89b30b63ecac941b1be2d9",
  measurementId: "G-E1NSVXVSVH"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);