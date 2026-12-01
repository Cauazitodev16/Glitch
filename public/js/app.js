
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    setPersistence,
    browserLocalPersistence,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// CONFIGURAÇÃO DO FIREBASE
const firebaseConfig = {
    apiKey: "AIzaSyDdGZsfDOqY7xqI_Nd4pUc52PkXH0Hjt0g",
    authDomain: "meetq-9b370.firebaseapp.com",
    projectId: "meetq-9b370",
    storageBucket: "meetq-9b370.firebasestorage.app",
    messagingSenderId: "889397323612",
    appId: "1:889397323612:web:fb375053f9cb15e7168399"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const authReady = setPersistence(auth, browserLocalPersistence);

// MENSAGENS DE ERRO
function mostrarErro(mensagem) {
    const elementoErro = document.querySelector("#erro");

    if (elementoErro) {
        elementoErro.textContent = mensagem;
    } else {
        alert(mensagem);
    }
}

function limparErro() {
    const elementoErro = document.querySelector("#erro");

    if (elementoErro) {
        elementoErro.textContent = "";
    }
}

// VISUALIZAR E OCULTAR SENHA
const botoesSenha = document.querySelectorAll(".toggle-password");

botoesSenha.forEach((botao) => {
    botao.addEventListener("click", () => {
        const campoId = botao.getAttribute("aria-controls");
        const campo = document.getElementById(campoId);

        if (!campo) return;

        const mostrarSenha = campo.type === "password";

        campo.type = mostrarSenha ? "text" : "password";

        botao.classList.toggle("is-visible", mostrarSenha);
        botao.setAttribute("aria-pressed", String(mostrarSenha));
        botao.setAttribute(
            "aria-label",
            mostrarSenha ? "Ocultar senha" : "Mostrar senha"
        );

        campo.focus();
    });
});

// VALIDAÇÃO DO E-MAIL
function emailValido(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
}

// DOMÍNIOS COM ERROS DE DIGITAÇÃO
const dominiosComErro = {
    "gmai.com": "gmail.com",
    "gmial.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gmaill.com": "gmail.com",
    "gmail.con": "gmail.com",
    "gmail.co": "gmail.com",
    "hotnail.com": "hotmail.com",
    "hotmai.com": "hotmail.com",
    "hotmal.com": "hotmail.com",
    "outlok.com": "outlook.com",
    "outloo.com": "outlook.com",
    "yaho.com": "yahoo.com",
    "yahoo.con": "yahoo.com"
};

function verificarDominioEmail(email) {
    const partes = email.toLowerCase().split("@");

    if (partes.length !== 2) {
        return null;
    }

    const usuario = partes[0];
    const dominio = partes[1];

    const dominioCorreto = dominiosComErro[dominio];

    if (dominioCorreto) {
        return `${usuario}@${dominioCorreto}`;
    }

    return null;
}

// VALIDAÇÃO DA SENHA
function senhaValida(senha) {
    const temOitoCaracteres = senha.length >= 8;
    const temNumero = /[0-9]/.test(senha);
    const temSimbolo = /[^A-Za-z0-9\s]/.test(senha);

    return temOitoCaracteres && temNumero && temSimbolo;
}

// ATUALIZA OS INDICADORES DA SENHA
function atualizarIndicador(id, valido) {
    const elemento = document.querySelector(`#${id}`);

    if (!elemento) return;

    const icone = elemento.querySelector(".requirement-icon");

    elemento.classList.toggle("valid", valido);

    if (icone) {
        icone.textContent = valido ? "" : "○";
    }
}

function atualizarRequisitosSenha() {
    const campo = document.querySelector("#senha");

    if (!campo) return;

    const senha = campo.value;

    atualizarIndicador("req-length", senha.length >= 8);
    atualizarIndicador("req-number", /[0-9]/.test(senha));
    atualizarIndicador("req-symbol", /[^A-Za-z0-9\s]/.test(senha));
}

// ATUALIZAÇÃO DOS REQUISITOS NO CADASTRO
const campoSenha = document.querySelector("#senha");
const formularioCadastro = document.querySelector("#registerForm");

if (campoSenha && formularioCadastro) {
    campoSenha.addEventListener("input", atualizarRequisitosSenha);
}

// LOGIN
async function fazerLogin() {
    limparErro();

    const email = document.querySelector("#email")?.value.trim();
    const senha = document.querySelector("#senha")?.value;

    if (!email || !senha) {
        mostrarErro("Preencha seu e-mail e sua senha.");
        return;
    }

    if (!emailValido(email)) {
        mostrarErro("Digite um e-mail válido.");
        return;
    }

    const sugestaoEmail = verificarDominioEmail(email);

    if (sugestaoEmail) {
        mostrarErro(`Você quis dizer ${sugestaoEmail}? Confira o domínio do seu e-mail.`);
        return;
    }

    const botao = document.querySelector("#loginBtn");

    if (botao) {
        botao.disabled = true;
    }

    try {
        await authReady;

        await signInWithEmailAndPassword(auth, email, senha);

        window.location.href = "home.html";

    } catch (erro) {
        console.error("Erro no login:", erro);

        const mensagens = {
            "auth/invalid-credential": "E-mail ou senha incorretos.",
            "auth/user-not-found": "Usuário não encontrado.",
            "auth/wrong-password": "Senha incorreta.",
            "auth/invalid-email": "Digite um e-mail válido.",
            "auth/too-many-requests": "Muitas tentativas. Tente novamente mais tarde."
        };

        mostrarErro(
            mensagens[erro.code] ||
            "Não foi possível entrar. Confira seus dados e tente novamente."
        );

    } finally {
        if (botao) {
            botao.disabled = false;
        }
    }
}

// BOTÃO DE LOGIN
const loginBtn = document.querySelector("#loginBtn");

if (loginBtn) {
    loginBtn.addEventListener("click", fazerLogin);
}

// CADASTRO
async function fazerCadastro() {
    limparErro();

    const nome = document.querySelector("#nome")?.value.trim();
    const email = document.querySelector("#email")?.value.trim();
    const senha = document.querySelector("#senha")?.value;

    if (!nome || !email || !senha) {
        mostrarErro("Preencha todos os campos.");
        return;
    }

    if (!emailValido(email)) {
        mostrarErro("Digite um e-mail válido, como nome@gmail.com.");
        return;
    }

    const sugestaoEmail = verificarDominioEmail(email);

    if (sugestaoEmail) {
        mostrarErro(`Você quis dizer ${sugestaoEmail}? Confira o domínio do seu e-mail.`);
        return;
    }

    if (senha.length < 8) {
        mostrarErro("A senha precisa ter pelo menos 8 caracteres.");
        return;
    }

    if (!/[0-9]/.test(senha)) {
        mostrarErro("Sua senha precisa conter pelo menos 1 número.");
        return;
    }

    if (!/[^A-Za-z0-9\s]/.test(senha)) {
        mostrarErro("Sua senha precisa conter pelo menos 1 símbolo, como @, _ ou -.");
        return;
    }

    if (!senhaValida(senha)) {
        mostrarErro("Sua senha não atende a todos os requisitos.");
        return;
    }

    const botao = document.querySelector("#btnCadastro");

    if (botao) {
        botao.disabled = true;
    }

    try {
        await authReady;

        const resultado = await createUserWithEmailAndPassword(
            auth,
            email,
            senha
        );

        await setDoc(doc(db, "users", resultado.user.uid), {
            uid: resultado.user.uid,
            name: nome,
            email: resultado.user.email,
            bio: "",
            about: "",
            photoURL: "",
            coverURL: "",
            status: "offline",
            platform: "",
            accentColor: "#ff7a18",
            favoriteGames: [],
            badges: [],
            posts: [],
            postsCount: 0,
            friendsCount: 0,
            eventsCount: 0,
            createdAt: serverTimestamp()
        });

        window.location.href = "home.html";

    } catch (erro) {
        console.error("Erro no cadastro:", erro);

        const mensagens = {
            "auth/email-already-in-use": "Este e-mail já está cadastrado.",
            "auth/invalid-email": "Digite um e-mail válido.",
            "auth/weak-password": "A senha não atende aos requisitos.",
            "auth/too-many-requests": "Muitas tentativas. Tente novamente mais tarde."
        };

        mostrarErro(
            mensagens[erro.code] ||
            "Não foi possível criar sua conta."
        );

    } finally {
        if (botao) {
            botao.disabled = false;
        }
    }
}

// BOTÃO DE CADASTRO
const registerBtn = document.querySelector("#btnCadastro");

if (registerBtn) {
    registerBtn.addEventListener("click", fazerCadastro);
}

// PERMITE USAR ENTER NOS FORMULÁRIOS
const formularioLogin = document.querySelector("#loginForm");

if (formularioLogin) {
    formularioLogin.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            fazerLogin();
        }
    });
}

if (formularioCadastro) {
    formularioCadastro.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            fazerCadastro();
        }
    });
}
