// 👇 把這裡換成你自己Firebase專案的設定值（在「專案設定」頁面複製）
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyCFt6rVvTU1ghETTSUKYZhOm25oUHTgMi4",
    authDomain: "ipas-study-plan.firebaseapp.com",
    projectId: "ipas-study-plan",
    storageBucket: "ipas-study-plan.firebasestorage.app",
    messagingSenderId: "488783820335",
    appId: "1:488783820335:web:9cfed5aee4f5b2ce98b8da"
  };

  // 👇 把這裡換成你想授權登入的Gmail帳號，可以填多個
  const ALLOWED_EMAILS = [
    "cathy10122@gmail.com"
  ];

  firebase.initializeApp(FIREBASE_CONFIG);
  const auth = firebase.auth();
  const googleProvider = new firebase.auth.GoogleAuthProvider();

  function showGate(msg) {
    document.getElementById('loginGate').classList.remove('hidden');
    document.getElementById('appContent').classList.remove('visible');
    const msgEl = document.getElementById('loginMsg');
    if (msgEl) msgEl.textContent = msg || '';
  }

  function showApp() {
    document.getElementById('loginGate').classList.add('hidden');
    document.getElementById('appContent').classList.add('visible');
  }

  function signInWithGoogle() {
    const msgEl = document.getElementById('loginMsg');
    if (msgEl) msgEl.textContent = '登入中...';
    auth.signInWithPopup(googleProvider).catch((error) => {
      console.error('登入失敗', error);
      if (msgEl) msgEl.textContent = '登入失敗，請再試一次（' + error.code + '）';
    });
  }

  function signOutUser() {
    auth.signOut();
  }

  auth.onAuthStateChanged((user) => {
    if (!user) {
      showGate('');
      return;
    }
    const email = (user.email || '').toLowerCase();
    const allowed = ALLOWED_EMAILS.map(e => e.toLowerCase()).includes(email);
    if (allowed) {
      showApp();
    } else {
      showGate(`此帳號（${user.email}）沒有被授權查看這份教材，請聯絡管理者，或改用授權的帳號登入。`);
      auth.signOut();
    }
  });
