
import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


// =====================================================
// CONFIGURAÇÃO DO FIREBASE
// =====================================================

const firebaseConfig = {
    apiKey: "AIzaSyDdGZsfDOqY7xqI_Nd4pUc52PkXH0Hjtg",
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


// Utiliza a mesma persistência configurada no login.
const authReady = setPersistence(
    auth,
    browserLocalPersistence
);


// =====================================================
// ELEMENTOS DA PÁGINA
// =====================================================

const feedbackForm = document.getElementById("feedbackForm");
const feedbackType = document.getElementById("feedbackType");
const feedbackTitle = document.getElementById("feedbackTitle");
const feedbackMessage = document.getElementById("feedbackMessage");

const characterCounter = document.getElementById("characterCounter");
const feedbackStatus = document.getElementById("feedbackStatus");
const sendFeedbackButton = document.getElementById("sendFeedback");

let currentUser = null;


// =====================================================
// TEMA
// =====================================================

function aplicarTema() {
    const tema = localStorage.getItem("tema") || "escuro";

    const temaClaro = tema === "claro" || tema === "light";

    document.body.classList.toggle("light-mode", temaClaro);
    document.body.classList.toggle("light-theme", temaClaro);
}

aplicarTema();


// =====================================================
// CONTADOR DE CARACTERES
// =====================================================

function atualizarContador() {
    const quantidade = feedbackMessage.value.length;

    characterCounter.textContent = `${quantidade}/1500`;
}

feedbackMessage.addEventListener("input", atualizarContador);

atualizarContador();


// =====================================================
// MENSAGENS NA TELA
// =====================================================

function mostrarStatus(mensagem, tipo = "normal") {
    feedbackStatus.textContent = mensagem;

    if (tipo === "sucesso") {
        feedbackStatus.style.color = "#35c978";
    } else if (tipo === "erro") {
        feedbackStatus.style.color = "#ff5b5b";
    } else {
        feedbackStatus.style.color = "";
    }
}


// =====================================================
// VERIFICAÇÃO DE AUTENTICAÇÃO
// =====================================================

sendFeedbackButton.disabled = true;

async function verificarAutenticacao() {
    try {
        // Aguarda a configuração da persistência.
        await authReady;

        onAuthStateChanged(auth, (user) => {
            if (!user) {
                currentUser = null;

                window.location.replace("index.html");
                return;
            }

            currentUser = user;
            sendFeedbackButton.disabled = false;
        });

    } catch (error) {
        console.error(
            "Erro ao verificar autenticação:",
            error
        );

        mostrarStatus(
            "Não foi possível verificar sua sessão. Atualize a página.",
            "erro"
        );
    }
}

verificarAutenticacao();


// =====================================================
// ENVIO DO FEEDBACK
// =====================================================

feedbackForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) {
        mostrarStatus(
            "Aguarde a verificação da sua sessão.",
            "erro"
        );

        return;
    }

    const tipo = feedbackType.value;
    const titulo = feedbackTitle.value.trim();
    const mensagem = feedbackMessage.value.trim();

    const tiposPermitidos = [
        "suggestion",
        "problem",
        "experience",
        "other"
    ];

    // Validação do tipo.

    if (!tiposPermitidos.includes(tipo)) {
        mostrarStatus(
            "Selecione um tipo de feedback válido.",
            "erro"
        );

        return;
    }

    // Validação do título.

    if (!titulo || titulo.length > 80) {
        mostrarStatus(
            "O título deve ter entre 1 e 80 caracteres.",
            "erro"
        );

        feedbackTitle.focus();
        return;
    }

    // Validação da mensagem.

    if (!mensagem || mensagem.length > 1500) {
        mostrarStatus(
            "A mensagem deve ter entre 1 e 1500 caracteres.",
            "erro"
        );

        feedbackMessage.focus();
        return;
    }

    // Bloqueia o botão durante o envio.

    sendFeedbackButton.disabled = true;
    mostrarStatus("Enviando seu feedback...");

    try {
        await addDoc(collection(db, "feedback"), {
            userUid: currentUser.uid,
            type: tipo,
            title: titulo,
            message: mensagem,
            status: "new",
            createdAt: serverTimestamp()
        });

        feedbackForm.reset();

        atualizarContador();

        mostrarStatus(
            "Feedback enviado com sucesso! Obrigado por contribuir com o Glitch.",
            "sucesso"
        );

    } catch (error) {
        console.error("Erro ao enviar feedback:", error);

        mostrarStatus(
            "Não foi possível enviar seu feedback. Tente novamente.",
            "erro"
        );

    } finally {
        sendFeedbackButton.disabled = false;
    }
});
