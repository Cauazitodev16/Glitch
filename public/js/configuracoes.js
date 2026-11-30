
import { initializeApp, getApp, getApps } from
    "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    getDoc,
    setDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// Use a mesma configuração Firebase do restante do Glitch.
const firebaseConfig = {
    apiKey: "AIzaSyDdGZsfDOqY7xqI_Nd4pUc52PkXH0Hjt0g",
    authDomain: "meetq-9b370.firebaseapp.com",
    projectId: "meetq-9b370",
    storageBucket: "meetq-9b370.firebasestorage.app",
    messagingSenderId: "889397323612",
    appId: "1:889397323612:web:fb375053f9cb15e7168399"
};

const app = getApps().length
    ? getApp()
    : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

const themeSelect = document.getElementById("themeSelect");
const messageNotifications =
    document.getElementById("messageNotifications");
const interactionNotifications =
    document.getElementById("interactionNotifications");
const publicProfile = document.getElementById("publicProfile");

const accountEmail = document.getElementById("accountEmail");
const accountName = document.getElementById("accountName");

const saveButton = document.getElementById("saveSettings");
const saveStatus = document.getElementById("saveStatus");
const logoutButton = document.getElementById("logoutButton");

let currentUser = null;

// Aplica o tema escolhido.
function aplicarTema(tema) {
    document.body.classList.toggle(
        "light-theme",
        tema === "light"
    );

    themeSelect.value = tema;
}

// Carrega as preferências.
async function carregarConfiguracoes(user) {
    currentUser = user;

    accountEmail.textContent = user.email || "Não informado";

    try {
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        const dados = userSnap.exists()
            ? userSnap.data()
            : {};

        accountName.textContent =
            dados.username || dados.displayName || user.displayName || "Não informado";

        const settings = dados.settings || {};

        themeSelect.value = settings.theme || "dark";

        messageNotifications.checked =
            settings.messageNotifications !== false;

        interactionNotifications.checked =
            settings.interactionNotifications !== false;

        publicProfile.checked =
            settings.publicProfile !== false;

        aplicarTema(themeSelect.value);

    } catch (error) {
        console.error("Erro ao carregar configurações:", error);
        saveStatus.textContent =
            "Não foi possível carregar todas as preferências.";
    }
}

// Salva as configurações no Firestore.
async function salvarConfiguracoes() {
    if (!currentUser) return;

    saveButton.disabled = true;
    saveStatus.textContent = "Salvando...";

    const settings = {
        theme: themeSelect.value,
        messageNotifications: messageNotifications.checked,
        interactionNotifications: interactionNotifications.checked,
        publicProfile: publicProfile.checked
    };

    try {
        await setDoc(
            doc(db, "users", currentUser.uid),
            { settings },
            { merge: true }
        );

        aplicarTema(settings.theme);

        saveStatus.textContent = "Configurações salvas!";

    } catch (error) {
        console.error("Erro ao salvar configurações:", error);

        saveStatus.textContent =
            "Erro ao salvar. Verifique as permissões do Firestore.";

    } finally {
        saveButton.disabled = false;
    }
}

// Atualiza a visualização do tema antes de salvar.
themeSelect.addEventListener("change", () => {
    aplicarTema(themeSelect.value);
});

saveButton.addEventListener("click", salvarConfiguracoes);

// Sair da conta.
logoutButton.addEventListener("click", async () => {
    const confirmar = confirm("Deseja realmente sair da sua conta?");

    if (!confirmar) return;

    try {
        await signOut(auth);
        window.location.replace("index.html");
    } catch (error) {
        console.error("Erro ao sair:", error);
        saveStatus.textContent = "Não foi possível sair da conta.";
    }
});

// Verifica autenticação.
onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    await carregarConfiguracoes(user);
});
