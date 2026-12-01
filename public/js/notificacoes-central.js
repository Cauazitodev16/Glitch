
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
    query,
    orderBy,
    limit,
    onSnapshot,
    updateDoc,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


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

const notificationList =
    document.getElementById("notificationList");

const unreadCount =
    document.getElementById("unreadCount");

const markAllButton =
    document.getElementById("markAllNotifications");

const filterAll =
    document.getElementById("filterAll");

const filterUnread =
    document.getElementById("filterUnread");

const filterRead =
    document.getElementById("filterRead");


/* =========================================================
   VARIÁVEIS
========================================================= */

let currentUser = null;
let notifications = [];
let currentFilter = "all";
let unsubscribeNotifications = null;
let markingAll = false;


/* =========================================================
   TEMA
========================================================= */

function aplicarTemaSalvo() {
    const tema = localStorage.getItem("tema") || "dark";

    const temaClaro = tema === "light" || tema === "claro";

    document.body.classList.toggle("light-mode", temaClaro);
    document.body.classList.toggle("light-theme", temaClaro);
}

aplicarTemaSalvo();


/* =========================================================
   ESTADOS DA LISTA
========================================================= */

function mostrarCarregamento() {
    notificationList.innerHTML = `
        <div class="notification-loading">
            <div class="loading-spinner"></div>
            <p>Carregando notificações...</p>
        </div>
    `;
}

function mostrarEstadoVazio(titulo, mensagem) {
    notificationList.replaceChildren();

    const container = document.createElement("div");
    container.className = "notification-empty";

    const icon = document.createElement("div");
    icon.className = "empty-notification-icon";

    icon.innerHTML = `
        <svg viewBox="0 0 24 24">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>
        </svg>
    `;

    const heading = document.createElement("h3");
    heading.textContent = titulo;

    const paragraph = document.createElement("p");
    paragraph.textContent = mensagem;

    container.append(icon, heading, paragraph);
    notificationList.appendChild(container);
}

function mostrarErro(mensagem) {
    notificationList.replaceChildren();

    const container = document.createElement("div");
    container.className = "notification-error";

    const paragraph = document.createElement("p");
    paragraph.textContent = mensagem;

    container.appendChild(paragraph);
    notificationList.appendChild(container);
}


/* =========================================================
   DATA E HORÁRIO
========================================================= */

function formatarData(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") {
        return "Data não disponível";
    }

    const data = timestamp.toDate();

    return data.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}


/* =========================================================
   CONTADOR DE NÃO LIDAS
========================================================= */

function atualizarContador() {
    const quantidade = notifications.filter(
        notification => notification.read !== true
    ).length;

    unreadCount.textContent = quantidade > 99
        ? "99+"
        : String(quantidade);

    markAllButton.disabled =
        quantidade === 0 || markingAll;
}


/* =========================================================
   FILTROS
========================================================= */

function configurarFiltro(filtro) {
    currentFilter = filtro;

    filterAll.classList.toggle(
        "active",
        filtro === "all"
    );

    filterUnread.classList.toggle(
        "active",
        filtro === "unread"
    );

    filterRead.classList.toggle(
        "active",
        filtro === "read"
    );

    renderizarNotificacoes();
}

filterAll.addEventListener("click", () => {
    configurarFiltro("all");
});

filterUnread.addEventListener("click", () => {
    configurarFiltro("unread");
});

filterRead.addEventListener("click", () => {
    configurarFiltro("read");
});


/* =========================================================
   ÍCONE DA NOTIFICAÇÃO
========================================================= */

function criarIconeNotificacao() {
    const container = document.createElement("div");
    container.className = "notification-icon";

    container.innerHTML = `
        <svg viewBox="0 0 24 24">
            <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-4.8a9 9 0 0 1-.9-4.2A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8z"/>
            <path d="M8 10h8M8 14h5"/>
        </svg>
    `;

    return container;
}


/* =========================================================
   ABRIR NOTIFICAÇÃO
========================================================= */

async function abrirNotificacao(notification) {
    if (!currentUser || !notification.id) {
        return;
    }

    try {
        if (!notification.read) {
            const referencia = doc(
                db,
                "notifications",
                currentUser.uid,
                "items",
                notification.id
            );

            await updateDoc(referencia, {
                read: true
            });
        }

        if (notification.conversationId) {
            window.location.href =
                `mensagens.html?conversation=${encodeURIComponent(notification.conversationId)}`;

            return;
        }

        // Notificações sem conversa apenas são marcadas como lidas.
        renderizarNotificacoes();

    } catch (error) {
        console.error(
            "Erro ao abrir notificação:",
            error
        );

        alert(
            "Não foi possível abrir esta notificação. Tente novamente."
        );
    }
}


/* =========================================================
   CRIAR ITEM DA LISTA
========================================================= */

function criarItemNotificacao(notification) {
    const item = document.createElement("button");

    item.type = "button";
    item.className = "notification-item";

    item.style.width = "100%";
    item.style.textAlign = "left";
    item.style.color = "inherit";
    item.style.font = "inherit";
    item.style.cursor = "pointer";

    if (!notification.read) {
        item.classList.add("unread");
    }

    const icon = criarIconeNotificacao();

    const content = document.createElement("div");
    content.className = "notification-content";

    const title = document.createElement("h3");
    title.textContent = notification.title || "Notificação";

    const body = document.createElement("p");
    body.textContent = notification.body || "";

    const date = document.createElement("small");
    date.className = "notification-time";
    date.textContent = formatarData(notification.createdAt);

    content.append(title, body, date);

    item.append(icon, content);

    item.addEventListener("click", () => {
        abrirNotificacao(notification);
    });

    return item;
}


/* =========================================================
   RENDERIZAR NOTIFICAÇÕES
========================================================= */

function renderizarNotificacoes() {
    if (!notificationList) {
        return;
    }

    atualizarContador();

    let notificacoesFiltradas = [...notifications];

    if (currentFilter === "unread") {
        notificacoesFiltradas = notificacoesFiltradas.filter(
            notification => notification.read !== true
        );
    }

    if (currentFilter === "read") {
        notificacoesFiltradas = notificacoesFiltradas.filter(
            notification => notification.read === true
        );
    }

    notificationList.replaceChildren();

    if (notificacoesFiltradas.length === 0) {
        if (currentFilter === "unread") {
            mostrarEstadoVazio(
                "Tudo em dia!",
                "Você não possui notificações não lidas."
            );
        } else if (currentFilter === "read") {
            mostrarEstadoVazio(
                "Nenhuma notificação lida",
                "As notificações que você já abriu aparecerão aqui."
            );
        } else {
            mostrarEstadoVazio(
                "Nenhuma notificação por enquanto",
                "Quando você receber uma notificação, ela aparecerá aqui."
            );
        }

        return;
    }

    notificacoesFiltradas.forEach(notification => {
        const item = criarItemNotificacao(notification);
        notificationList.appendChild(item);
    });
}


/* =========================================================
   MARCAR TODAS COMO LIDAS
========================================================= */

markAllButton.addEventListener("click", async () => {
    if (!currentUser || markingAll) {
        return;
    }

    const naoLidas = notifications.filter(
        notification => notification.read !== true
    );

    if (naoLidas.length === 0) {
        return;
    }

    markingAll = true;
    atualizarContador();

    try {
        const lote = writeBatch(db);

        naoLidas.forEach(notification => {
            const referencia = doc(
                db,
                "notifications",
                currentUser.uid,
                "items",
                notification.id
            );

            lote.update(referencia, {
                read: true
            });
        });

        await lote.commit();

    } catch (error) {
        console.error(
            "Erro ao marcar todas como lidas:",
            error
        );

        alert(
            "Não foi possível marcar todas as notificações como lidas."
        );

    } finally {
        markingAll = false;
        atualizarContador();
    }
});


/* =========================================================
   BUSCAR NOTIFICAÇÕES NO FIRESTORE
========================================================= */

function iniciarNotificacoes(user) {
    if (unsubscribeNotifications) {
        unsubscribeNotifications();
        unsubscribeNotifications = null;
    }

    notifications = [];
    mostrarCarregamento();
    atualizarContador();

    const referencia = collection(
        db,
        "notifications",
        user.uid,
        "items"
    );

    const consulta = query(
        referencia,
        orderBy("createdAt", "desc"),
        limit(100)
    );

    unsubscribeNotifications = onSnapshot(
        consulta,

        snapshot => {
            notifications = snapshot.docs.map(documento => ({
                id: documento.id,
                ...documento.data()
            }));

            renderizarNotificacoes();
        },

        error => {
            console.error(
                "Erro ao carregar notificações:",
                error
            );

            mostrarErro(
                "Não foi possível carregar suas notificações. Verifique sua conexão e tente novamente."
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
        if (unsubscribeNotifications) {
            unsubscribeNotifications();
            unsubscribeNotifications = null;
        }

        window.location.href = "index.html";
        return;
    }

    iniciarNotificacoes(user);
});


/* =========================================================
   LIMPEZA
========================================================= */

window.addEventListener("beforeunload", () => {
    if (unsubscribeNotifications) {
        unsubscribeNotifications();
    }
});
