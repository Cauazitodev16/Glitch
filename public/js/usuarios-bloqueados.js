
import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    getDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import {
    desbloquearUsuario
} from "./safety.js";


/* =========================================================
   FIREBASE
========================================================= */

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


/* =========================================================
   ELEMENTOS DA PÁGINA
========================================================= */

const blockedList = document.getElementById("blockedList");
const blockedCount = document.getElementById("blockedCount");


/* =========================================================
   VARIÁVEIS
========================================================= */

let currentUser = null;
let unsubscribeBlocked = null;
let blockedUsers = [];
let renderVersion = 0;

const unlockingUsers = new Set();


/* =========================================================
   TEMA
========================================================= */

function aplicarTemaSalvo() {
    const tema = localStorage.getItem("tema") || "dark";

    const temaClaro =
        tema === "light" || tema === "claro";

    document.body.classList.toggle(
        "light-mode",
        temaClaro
    );

    document.body.classList.toggle(
        "light-theme",
        temaClaro
    );
}

aplicarTemaSalvo();


/* =========================================================
   FUNÇÕES AUXILIARES
========================================================= */

function criarElemento(tag, classe, conteudo) {
    const elemento = document.createElement(tag);

    if (classe) {
        elemento.className = classe;
    }

    if (conteudo !== undefined) {
        elemento.textContent = conteudo;
    }

    return elemento;
}

function obterIniciais(nome) {
    const partes = String(nome || "Jogador")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (partes.length === 0) {
        return "J";
    }

    if (partes.length === 1) {
        return partes[0].substring(0, 2).toUpperCase();
    }

    return (
        partes[0][0] +
        partes[partes.length - 1][0]
    ).toUpperCase();
}

function imagemSegura(url) {
    if (typeof url !== "string" || !url.trim()) {
        return "";
    }

    try {
        const endereco = new URL(url);

        return endereco.protocol === "https:"
            ? endereco.href
            : "";
    } catch {
        return "";
    }
}


/* =========================================================
   JANELA PERSONALIZADA DO GLITCH
========================================================= */

function criarJanelaPersonalizada() {
    const overlay = criarElemento(
        "div",
        "blocked-modal-overlay"
    );

    overlay.setAttribute("aria-hidden", "true");

    const modal = criarElemento(
        "div",
        "blocked-modal"
    );

    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "blockedModalTitle");

    const icone = criarElemento(
        "div",
        "blocked-modal-icon"
    );

    icone.innerHTML = `
        <svg viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 21a8 8 0 0 1 16 0"/>
            <path d="m19 5 4 4m0-4-4 4"/>
        </svg>
    `;

    const titulo = criarElemento(
        "h2",
        "blocked-modal-title",
        "Desbloquear usuário"
    );

    titulo.id = "blockedModalTitle";

    const mensagem = criarElemento(
        "p",
        "blocked-modal-message"
    );

    const acoes = criarElemento(
        "div",
        "blocked-modal-actions"
    );

    const cancelar = criarElemento(
        "button",
        "blocked-modal-cancel",
        "Cancelar"
    );

    cancelar.type = "button";

    const confirmar = criarElemento(
        "button",
        "blocked-modal-confirm",
        "Desbloquear"
    );

    confirmar.type = "button";

    acoes.append(cancelar, confirmar);

    modal.append(
        icone,
        titulo,
        mensagem,
        acoes
    );

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    let resolverAtual = null;

    function fechar(resultado) {
        overlay.classList.remove("show");
        overlay.setAttribute("aria-hidden", "true");

        document.removeEventListener(
            "keydown",
            tratarTecla
        );

        if (resolverAtual) {
            resolverAtual(resultado);
            resolverAtual = null;
        }
    }

    function tratarTecla(evento) {
        if (evento.key === "Escape") {
            fechar(false);
        }
    }

    function abrir({
        titulo: textoTitulo,
        mensagem: textoMensagem,
        tipo = "confirmacao",
        textoConfirmar = "Desbloquear",
        textoCancelar = "Cancelar"
    }) {
        return new Promise(resolve => {
            resolverAtual = resolve;

            titulo.textContent = textoTitulo;
            mensagem.textContent = textoMensagem;

            confirmar.textContent = textoConfirmar;

            cancelar.textContent = textoCancelar;

            cancelar.hidden = tipo === "aviso";

            if (tipo === "aviso") {
                confirmar.textContent = "Entendi";
            }

            confirmar.classList.toggle(
                "modal-danger",
                tipo === "confirmacao"
            );

            confirmar.classList.toggle(
                "modal-success",
                tipo === "sucesso"
            );

            overlay.classList.add("show");
            overlay.setAttribute("aria-hidden", "false");

            document.addEventListener(
                "keydown",
                tratarTecla
            );

            confirmar.focus();
        });
    }

    cancelar.addEventListener("click", () => {
        fechar(false);
    });

    confirmar.addEventListener("click", () => {
        fechar(true);
    });

    overlay.addEventListener("click", evento => {
        if (evento.target === overlay) {
            fechar(false);
        }
    });

    return {
        abrir,
        remover: () => overlay.remove()
    };
}

const janelaGlitch = criarJanelaPersonalizada();


async function mostrarAviso(titulo, mensagem, tipo = "aviso") {
    await janelaGlitch.abrir({
        titulo,
        mensagem,
        tipo,
        textoConfirmar: "Entendi"
    });
}


/* =========================================================
   ESTADOS DA PÁGINA
========================================================= */

function mostrarCarregamento() {
    blockedList.replaceChildren();

    const container = criarElemento(
        "div",
        "blocked-loading"
    );

    const spinner = criarElemento(
        "div",
        "loading-spinner"
    );

    const mensagem = criarElemento(
        "p",
        "",
        "Carregando usuários bloqueados..."
    );

    container.append(spinner, mensagem);
    blockedList.appendChild(container);
}

function mostrarEstadoVazio() {
    blockedList.replaceChildren();

    const container = criarElemento(
        "div",
        "blocked-empty"
    );

    const icon = criarElemento(
        "div",
        "blocked-empty-icon"
    );

    icon.innerHTML = `
        <svg viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 21a8 8 0 0 1 16 0"/>
            <path d="m19 5 4 4m0-4-4 4"/>
        </svg>
    `;

    const titulo = criarElemento(
        "h3",
        "",
        "Nenhum usuário bloqueado"
    );

    const mensagem = criarElemento(
        "p",
        "",
        "Você ainda não bloqueou nenhum jogador. Quando bloquear alguém, essa pessoa aparecerá aqui."
    );

    container.append(icon, titulo, mensagem);
    blockedList.appendChild(container);
}

function mostrarErro(mensagem) {
    blockedList.replaceChildren();

    const container = criarElemento(
        "div",
        "blocked-error"
    );

    const texto = criarElemento(
        "p",
        "",
        mensagem
    );

    container.appendChild(texto);
    blockedList.appendChild(container);
}


/* =========================================================
   BUSCAR PERFIL PÚBLICO
========================================================= */

async function buscarDadosUsuario(uid) {
    try {
        const referencia = doc(
            db,
            "publicUsers",
            uid
        );

        const resultado = await getDoc(referencia);

        if (!resultado.exists()) {
            return {
                uid,
                name: "Jogador indisponível",
                photoURL: ""
            };
        }

        const dados = resultado.data();

        return {
            uid,
            name:
                dados.name ||
                dados.displayName ||
                "Jogador",

            photoURL: imagemSegura(dados.photoURL)
        };

    } catch (error) {
        console.error(
            `Erro ao buscar perfil ${uid}:`,
            error
        );

        return {
            uid,
            name: "Jogador",
            photoURL: ""
        };
    }
}


/* =========================================================
   AVATAR
========================================================= */

function criarAvatar(usuario) {
    const avatar = criarElemento(
        "div",
        "blocked-user-avatar"
    );

    avatar.textContent = obterIniciais(usuario.name);

    if (!usuario.photoURL) {
        return avatar;
    }

    const imagem = document.createElement("img");

    imagem.src = usuario.photoURL;
    imagem.alt = `Foto de ${usuario.name}`;
    imagem.loading = "lazy";

    imagem.style.width = "100%";
    imagem.style.height = "100%";
    imagem.style.objectFit = "cover";
    imagem.style.borderRadius = "50%";

    imagem.onerror = () => {
        imagem.onerror = null;
        imagem.remove();
    };

    avatar.appendChild(imagem);

    return avatar;
}


/* =========================================================
   DESBLOQUEAR USUÁRIO
========================================================= */

async function tratarDesbloqueio(usuario, botao) {
    if (
        !currentUser ||
        unlockingUsers.has(usuario.uid)
    ) {
        return;
    }

    const confirmar = await janelaGlitch.abrir({
        titulo: "Desbloquear usuário?",
        mensagem: `Tem certeza de que deseja desbloquear ${usuario.name}?`,
        tipo: "confirmacao",
        textoConfirmar: "Desbloquear",
        textoCancelar: "Cancelar"
    });

    if (!confirmar) {
        return;
    }

    unlockingUsers.add(usuario.uid);

    botao.disabled = true;
    botao.textContent = "Desbloqueando...";

    try {
        await desbloquearUsuario(usuario.uid);

        await mostrarAviso(
            "Usuário desbloqueado!",
            `${usuario.name} foi desbloqueado com sucesso.`,
            "sucesso"
        );

    } catch (error) {
        console.error(
            "Erro ao desbloquear usuário:",
            error
        );

        await mostrarAviso(
            "Não foi possível desbloquear",
            "Ocorreu um erro ao desbloquear este usuário. Verifique sua conexão e tente novamente."
        );

        botao.disabled = false;
        botao.textContent = "Desbloquear";

    } finally {
        unlockingUsers.delete(usuario.uid);
    }
}


/* =========================================================
   CRIAR ITEM DE USUÁRIO
========================================================= */

function criarItemUsuario(usuario) {
    const item = criarElemento(
        "article",
        "blocked-user"
    );

    const avatar = criarAvatar(usuario);

    const informacoes = criarElemento(
        "div",
        "blocked-user-info"
    );

    const nome = criarElemento(
        "h3",
        "",
        usuario.name
    );

    const descricao = criarElemento(
        "p",
        "",
        "Usuário bloqueado"
    );

    informacoes.append(nome, descricao);

    const acoes = criarElemento(
        "div",
        "blocked-user-actions"
    );

    const botao = criarElemento(
        "button",
        "unblock-btn",
        "Desbloquear"
    );

    botao.type = "button";

    botao.addEventListener("click", () => {
        tratarDesbloqueio(usuario, botao);
    });

    acoes.appendChild(botao);

    item.append(
        avatar,
        informacoes,
        acoes
    );

    return item;
}


/* =========================================================
   RENDERIZAR LISTA
========================================================= */

function renderizarUsuarios() {
    blockedCount.textContent =
        String(blockedUsers.length);

    blockedList.replaceChildren();

    if (blockedUsers.length === 0) {
        mostrarEstadoVazio();
        return;
    }

    blockedUsers.forEach(usuario => {
        const item = criarItemUsuario(usuario);

        blockedList.appendChild(item);
    });
}


/* =========================================================
   ATUALIZAR LISTA COM OS PERFIS
========================================================= */

async function atualizarLista(snapshot) {
    const versaoAtual = ++renderVersion;

    const idsBloqueados = snapshot.docs.map(
        documento => documento.id
    );

    if (idsBloqueados.length === 0) {
        blockedUsers = [];
        renderizarUsuarios();
        return;
    }

    try {
        const perfis = await Promise.all(
            idsBloqueados.map(uid =>
                buscarDadosUsuario(uid)
            )
        );

        if (
            versaoAtual !== renderVersion ||
            !currentUser
        ) {
            return;
        }

        const ordem = new Map(
            idsBloqueados.map((uid, index) => [
                uid,
                index
            ])
        );

        blockedUsers = perfis.sort(
            (a, b) =>
                ordem.get(a.uid) - ordem.get(b.uid)
        );

        renderizarUsuarios();

    } catch (error) {
        console.error(
            "Erro ao atualizar lista de bloqueados:",
            error
        );

        mostrarErro(
            "Não foi possível carregar os perfis dos usuários bloqueados."
        );
    }
}


/* =========================================================
   INICIAR MONITORAMENTO DOS BLOQUEIOS
========================================================= */

function iniciarListaBloqueados(user) {
    if (unsubscribeBlocked) {
        unsubscribeBlocked();
        unsubscribeBlocked = null;
    }

    blockedUsers = [];
    blockedCount.textContent = "0";

    mostrarCarregamento();

    const referencia = collection(
        db,
        "users",
        user.uid,
        "blocked"
    );

    unsubscribeBlocked = onSnapshot(
        referencia,

        snapshot => {
            atualizarLista(snapshot);
        },

        error => {
            console.error(
                "Erro ao carregar bloqueios:",
                error
            );

            mostrarErro(
                "Não foi possível carregar sua lista de bloqueados. Verifique sua conexão e as permissões do Firestore."
            );
        }
    );
}


/* =========================================================
   AUTENTICAÇÃO
========================================================= */

onAuthStateChanged(auth, user => {
    currentUser = user;

    if (!user) {
        if (unsubscribeBlocked) {
            unsubscribeBlocked();
            unsubscribeBlocked = null;
        }

        blockedUsers = [];
        window.location.href = "index.html";
        return;
    }

    iniciarListaBloqueados(user);
});


/* =========================================================
   LIMPEZA
========================================================= */

window.addEventListener("beforeunload", () => {
    if (unsubscribeBlocked) {
        unsubscribeBlocked();
        unsubscribeBlocked = null;
    }

    janelaGlitch.remover();
});
