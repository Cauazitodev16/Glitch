
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
    getFirestore, doc, getDoc, collection, addDoc, onSnapshot,
    query, orderBy, limit, serverTimestamp, runTransaction, updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDdGZsfDOqY7xqI_Nd4pUc52PkXH0Hjt0g",
    authDomain: "meetq-9b370.firebaseapp.com",
    projectId: "meetq-9b370",
    storageBucket: "meetq-9b370.firebasestorage.app",
    messagingSenderId: "889397323612",
    appId: "1:889397323612:web:fb375053f9cb15e7168399"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);

const lobbyId = new URLSearchParams(window.location.search).get("id");
const roomRef = lobbyId ? doc(db, "lobbies", lobbyId) : null;

let currentUser = null;
let currentProfile = {};
let stopRoomListener = null;
let stopChatListener = null;
let envioEmAndamento = false;
let saidaEmAndamento = false;

const JANELA_EDICAO_MS = 15 * 60 * 1000;
let relogioEdicao = null;

const gameNames = {
    valorant: "VALORANT",
    cs2: "COUNTER-STRIKE 2",
    "rocket-league": "ROCKET LEAGUE",
    minecraft: "MINECRAFT",
    outro: "OUTRO JOGO"
};

/* =========================================
   AVISOS
========================================= */

function setNotice(message) {
    const notice = $("roomNotice");
    if (notice) notice.textContent = message;
}

/* =========================================
   MODAL DE CONFIRMAÇÃO GLITCH
========================================= */

function confirmarAcaoGlitch({
    titulo,
    descricao,
    textoConfirmar = "Confirmar",
    perigo = false
}) {
    return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.className = "lobby-confirm-overlay";

        const modal = document.createElement("div");
        modal.className = "lobby-confirm-modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "lobbyConfirmTitle");
        modal.setAttribute("aria-describedby", "lobbyConfirmDescription");

        const cabecalho = document.createElement("div");
        cabecalho.className = "lobby-confirm-header";

        const tituloElemento = document.createElement("h2");
        tituloElemento.id = "lobbyConfirmTitle";
        tituloElemento.textContent = titulo;

        const descricaoElemento = document.createElement("p");
        descricaoElemento.id = "lobbyConfirmDescription";
        descricaoElemento.textContent = descricao;

        const acoes = document.createElement("div");
        acoes.className = "lobby-confirm-actions";

        const cancelar = document.createElement("button");
        cancelar.type = "button";
        cancelar.className = "lobby-confirm-cancel";
        cancelar.textContent = "Cancelar";

        const confirmar = document.createElement("button");
        confirmar.type = "button";
        confirmar.className = perigo
            ? "lobby-confirm-button danger"
            : "lobby-confirm-button";
        confirmar.textContent = textoConfirmar;

        cabecalho.append(tituloElemento, descricaoElemento);
        acoes.append(cancelar, confirmar);
        modal.append(cabecalho, acoes);
        overlay.appendChild(modal);

        const overflowAnterior = document.body.style.overflow;
        let finalizado = false;

        function fechar(resultado) {
            if (finalizado) return;

            finalizado = true;

            document.removeEventListener("keydown", lidarComTecla);
            overlay.remove();
            document.body.style.overflow = overflowAnterior;

            resolve(resultado);
        }

        function lidarComTecla(event) {
            if (event.key === "Escape") {
                fechar(false);
            }

            if (event.key === "Enter") {
                event.preventDefault();
                fechar(true);
            }
        }

        cancelar.addEventListener("click", () => fechar(false));
        confirmar.addEventListener("click", () => fechar(true));

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                fechar(false);
            }
        });

        document.addEventListener("keydown", lidarComTecla);

        document.body.appendChild(overlay);
        document.body.style.overflow = "hidden";

        cancelar.focus();
    });
}

/* =========================================
   FUNÇÕES AUXILIARES
========================================= */

function escapeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function safePhoto(value) {
    if (typeof value !== "string" || !value) return "";

    try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
        return "";
    }
}

function formatTime(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") {
        return "agora";
    }

    return timestamp.toDate().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

/* =========================================
   PARTICIPANTES
========================================= */

function renderParticipants(lobby) {
    const list = $("participantList");
    const members = Array.isArray(lobby.members) ? lobby.members : [];

    $("participantCount").textContent = String(members.length);
    $("roomCapacity").textContent =
        `${members.length} / ${lobby.maxPlayers} jogadores`;

    if (!members.length) {
        list.innerHTML =
            '<p class="muted-message">Ainda não há participantes nesta sala.</p>';
        return;
    }

    list.replaceChildren();

    members.forEach(member => {
        const item = document.createElement("div");
        item.className = "participant";

        const photo = safePhoto(member.photoURL);

        const avatar = photo
            ? `<img src="${escapeText(photo)}" alt="">`
            : escapeText((member.name || "J").charAt(0).toUpperCase());

        item.innerHTML = `
            <div class="participant-avatar">${avatar}</div>
            <div>
                <span class="participant-name">
                    ${escapeText(member.name || "Jogador")}
                </span>
                <span class="participant-role">
                    ${member.uid === lobby.ownerUid
                        ? "Criador da sala"
                        : "Participante"}
                </span>
            </div>
            ${member.uid === lobby.ownerUid
                ? '<span class="owner-tag">CRIADOR</span>'
                : ""}
        `;

        list.appendChild(item);
    });
}

/* =========================================
   EDIÇÃO DE MENSAGENS
========================================= */

function mensagemPodeSerEditada(message) {
    if (
        !message ||
        !message.createdAt ||
        typeof message.createdAt.toDate !== "function"
    ) {
        return false;
    }

    const enviadaEm = message.createdAt.toDate().getTime();

    return Date.now() - enviadaEm < JANELA_EDICAO_MS;
}

function atualizarPrazosEdicao() {
    document.querySelectorAll("[data-edit-deadline]").forEach(button => {
        const deadline = Number(button.dataset.editDeadline);

        if (Date.now() >= deadline) {
            button.remove();

            const menu = button.closest(".message-menu");

            if (menu) {
                const options = menu.querySelector(".message-menu-options");

                if (options && !options.querySelector("button")) {
                    menu.remove();
                }
            }
        }
    });
}

/* =========================================
   RENDERIZAR MENSAGENS
========================================= */

function renderMessages(snapshot) {
    const container = $("chatMessages");
    container.replaceChildren();

    if (snapshot.empty) {
        const empty = document.createElement("p");
        empty.className = "muted-message";
        empty.textContent = "Nenhuma mensagem ainda. Comece a conversa!";

        container.appendChild(empty);
        return;
    }

    const messages = snapshot.docs.slice().reverse();

    messages.forEach(messageDoc => {
        const message = messageDoc.data();

        const ownMessage =
            currentUser && message.senderUid === currentUser.uid;

        const canEdit = ownMessage && mensagemPodeSerEditada(message);

        const row = document.createElement("article");
        row.className = `chat-message${ownMessage ? " own-message" : ""}`;
        row.dataset.messageId = messageDoc.id;

        const header = document.createElement("div");
        header.className = "message-header";

        const meta = document.createElement("div");
        meta.className = "message-meta";

        const author = document.createElement("span");
        author.className = "message-author";
        author.textContent = ownMessage
            ? "Você"
            : (message.senderName || "Jogador");

        const time = document.createElement("time");
        time.className = "message-time";
        time.textContent = formatTime(message.createdAt);

        meta.append(author, time);
        header.appendChild(meta);

        if (ownMessage) {
            const menuWrap = document.createElement("div");
            menuWrap.className = "message-menu";

            const menuToggle = document.createElement("button");
            menuToggle.type = "button";
            menuToggle.className = "message-menu-toggle";
            menuToggle.setAttribute("aria-label", "Opções da mensagem");
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.textContent = "⋯";

            const options = document.createElement("div");
            options.className = "message-menu-options";
            options.hidden = true;

            if (canEdit) {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "message-action";
                editButton.textContent = "Editar mensagem";

                editButton.dataset.editDeadline = String(
                    message.createdAt.toDate().getTime() + JANELA_EDICAO_MS
                );

                editButton.addEventListener("click", () => {
                    iniciarEdicao(row, messageDoc.id, message.text || "");
                });

                options.appendChild(editButton);
            }

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "message-action delete-action";
            deleteButton.textContent = "Excluir mensagem";

            deleteButton.addEventListener("click", () => {
                excluirMensagem(messageDoc.id);
            });

            options.appendChild(deleteButton);

            menuToggle.addEventListener("click", () => {
                const isOpen = !options.hidden;

                document.querySelectorAll(".message-menu-options")
                    .forEach(menu => menu.hidden = true);

                document.querySelectorAll(".message-menu-toggle")
                    .forEach(button => {
                        button.setAttribute("aria-expanded", "false");
                    });

                options.hidden = isOpen;
                menuToggle.setAttribute("aria-expanded", String(!isOpen));
            });

            menuWrap.append(menuToggle, options);
            header.appendChild(menuWrap);
        }

        const text = document.createElement("p");
        text.className = "message-text";
        text.textContent = message.text || "";

        const footer = document.createElement("div");
        footer.className = "message-footer";

        if (message.edited === true) {
            const edited = document.createElement("span");
            edited.className = "message-edited";
            edited.textContent = "editada";

            footer.appendChild(edited);
        }

        row.append(header, text, footer);
        container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;

    atualizarPrazosEdicao();
}

/* =========================================
   EDITAR MENSAGEM
========================================= */

function iniciarEdicao(row, messageId, originalText) {
    const messageText = row.querySelector(".message-text");

    if (!messageText || row.querySelector(".message-edit-form")) {
        return;
    }

    const form = document.createElement("form");
    form.className = "message-edit-form";

    const input = document.createElement("textarea");
    input.className = "message-edit-input";
    input.maxLength = 1000;
    input.value = originalText;
    input.required = true;

    const actions = document.createElement("div");
    actions.className = "message-edit-actions";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "edit-cancel";
    cancel.textContent = "Cancelar";

    cancel.addEventListener("click", () => {
        form.replaceWith(messageText);
    });

    const save = document.createElement("button");
    save.type = "submit";
    save.className = "edit-save";
    save.textContent = "Salvar";

    actions.append(cancel, save);
    form.append(input, actions);

    messageText.replaceWith(form);

    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const newText = input.value.trim();

        if (!newText || newText === originalText) {
            form.replaceWith(messageText);
            return;
        }

        if (
            Date.now() >=
            (Number(row.querySelector("[data-edit-deadline]")?.dataset.editDeadline) || 0)
        ) {
            setNotice(
                "O prazo de 15 minutos para editar esta mensagem terminou."
            );
            return;
        }

        save.disabled = true;
        save.textContent = "Salvando...";

        try {
            await updateDoc(
                doc(db, "lobbies", lobbyId, "messages", messageId),
                {
                    text: newText,
                    edited: true,
                    editedAt: serverTimestamp()
                }
            );

        } catch (error) {
            console.error("Erro ao editar mensagem:", error);

            setNotice(error.code === "permission-denied"
                ? "O prazo de edição terminou ou o Firebase não permitiu alterar esta mensagem."
                : "Não foi possível editar a mensagem. Tente novamente.");

            save.disabled = false;
            save.textContent = "Salvar";
        }
    });
}

/* =========================================
   EXCLUIR MENSAGEM
========================================= */

async function excluirMensagem(messageId) {
    const confirmado = await confirmarAcaoGlitch({
        titulo: "Excluir mensagem",
        descricao: "Tem certeza de que deseja excluir esta mensagem? Ela deixará de aparecer no chat.",
        textoConfirmar: "Excluir mensagem",
        perigo: true
    });

    if (!confirmado) return;

    try {
        await deleteDoc(
            doc(db, "lobbies", lobbyId, "messages", messageId)
        );

    } catch (error) {
        console.error("Erro ao excluir mensagem:", error);

        setNotice(error.code === "permission-denied"
            ? "O Firebase não permitiu excluir esta mensagem."
            : "Não foi possível excluir a mensagem. Tente novamente.");
    }
}

/* =========================================
   ACOMPANHAR CHAT
========================================= */

function startChatListener() {
    if (stopChatListener || !lobbyId) return;

    const messagesRef = collection(
        db,
        "lobbies",
        lobbyId,
        "messages"
    );

    const messagesQuery = query(
        messagesRef,
        orderBy("createdAt", "desc"),
        limit(100)
    );

    stopChatListener = onSnapshot(
        messagesQuery,
        renderMessages,
        error => {
            console.error("Erro ao acompanhar chat:", error);

            setNotice(
                "Não foi possível carregar o chat. Confira as regras do Firestore."
            );
        }
    );
}

if (!relogioEdicao) {
    relogioEdicao = window.setInterval(
        atualizarPrazosEdicao,
        1000
    );
}

/* =========================================
   ACOMPANHAR SALA
========================================= */

function startRoomListener() {
    if (stopRoomListener) {
        stopRoomListener();
    }

    stopRoomListener = onSnapshot(
        roomRef,
        snapshot => {
            if (!snapshot.exists()) {
                setNotice("Esta sala não existe mais.");
                window.location.replace("lobbies.html");
                return;
            }

            const lobby = snapshot.data();

            const members = Array.isArray(lobby.members)
                ? lobby.members
                : [];

            const isMember = members.some(
                member => member.uid === currentUser.uid
            );

            if (!isMember) {
                if (saidaEmAndamento) return;

                setNotice(
                    "Você não faz parte desta sala. Voltando para os lobbies..."
                );

                window.location.replace("lobbies.html");
                return;
            }

            $("roomGame").textContent =
                gameNames[lobby.game] || "LOBBY GLITCH";

            $("roomTitle").textContent =
                lobby.title || "Sala sem nome";

            $("roomDescription").textContent =
                lobby.description || "Sala criada pela comunidade Glitch.";

            renderParticipants(lobby);
            startChatListener();
        },
        error => {
            console.error("Erro ao acompanhar sala:", error);

            setNotice(
                "Não foi possível acessar esta sala. Verifique as permissões do Firestore."
            );
        }
    );
}

/* =========================================
   ENVIAR MENSAGEM
========================================= */

$("chatForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser || !lobbyId || envioEmAndamento) return;

    const input = $("chatInput");
    const text = input.value.trim();

    if (!text) return;

    envioEmAndamento = true;
    $("sendMessageButton").disabled = true;

    try {
        await addDoc(
            collection(db, "lobbies", lobbyId, "messages"),
            {
                text,
                senderUid: currentUser.uid,
                senderName: String(
                    currentProfile.name ||
                    currentUser.displayName ||
                    "Jogador"
                ).slice(0, 40),
                createdAt: serverTimestamp()
            }
        );

        input.value = "";
        input.focus();

    } catch (error) {
        console.error("Erro ao enviar mensagem:", error);

        setNotice(error.code === "permission-denied"
            ? "O Firebase ainda não permite enviar mensagens nesta sala."
            : "Não foi possível enviar a mensagem. Tente novamente.");

    } finally {
        envioEmAndamento = false;
        $("sendMessageButton").disabled = false;
    }
});

/* =========================================
   SAIR DA SALA
========================================= */

const leaveRoomButton = $("leaveRoomButton");
const leaveRoomTopButton = $("leaveRoomTopButton");

const leaveButtons = [
    leaveRoomButton,
    leaveRoomTopButton
].filter(Boolean);

async function sairDaSala() {
    if (!currentUser || !lobbyId || saidaEmAndamento) return;

    const confirmado = await confirmarAcaoGlitch({
        titulo: "Sair da sala",
        descricao: "Tem certeza de que deseja sair desta sala? Você precisará entrar novamente para participar do chat.",
        textoConfirmar: "Sair da sala",
        perigo: true
    });

    if (!confirmado) return;

    saidaEmAndamento = true;

    leaveButtons.forEach(button => {
        button.disabled = true;
        button.textContent = "Saindo...";
    });

    setNotice("Atualizando participantes...");

    if (stopRoomListener) {
        stopRoomListener();
        stopRoomListener = null;
    }

    if (stopChatListener) {
        stopChatListener();
        stopChatListener = null;
    }

    try {
        await runTransaction(db, async transaction => {
            const snapshot = await transaction.get(roomRef);

            if (!snapshot.exists()) return;

            const lobby = snapshot.data();

            const members = Array.isArray(lobby.members)
                ? lobby.members
                : [];

            const souMembro = members.some(
                member => member.uid === currentUser.uid
            );

            if (!souMembro) return;

            // O criador encerra a sala ao sair.
            if (lobby.ownerUid === currentUser.uid) {
                transaction.delete(roomRef);
                return;
            }

            const novosMembros = members.filter(
                member => member.uid !== currentUser.uid
            );

            transaction.update(roomRef, {
                members: novosMembros,
                status: "open"
            });
        });

        setNotice("Você saiu da sala.");
        window.location.replace("lobbies.html");

    } catch (error) {
        console.error("Erro ao sair da sala:", error);

        saidaEmAndamento = false;

        leaveButtons.forEach(button => {
            button.disabled = false;
        });

        if (leaveRoomButton) {
            leaveRoomButton.textContent = "Sair da sala";
        }

        if (leaveRoomTopButton) {
            leaveRoomTopButton.textContent = "← Sair e voltar aos lobbies";
        }

        setNotice(error.code === "permission-denied"
            ? "O Firebase não permitiu atualizar os participantes. Confira as regras publicadas."
            : "Não foi possível sair da sala. Tente novamente.");

        startRoomListener();
    }
}

leaveButtons.forEach(button => {
    button.addEventListener("click", sairDaSala);
});

/* =========================================
   AUTENTICAÇÃO
========================================= */

onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    if (!lobbyId || !roomRef) {
        window.location.replace("lobbies.html");
        return;
    }

    currentUser = user;

    try {
        const profileSnap = await getDoc(
            doc(db, "users", user.uid)
        );

        currentProfile = profileSnap.exists()
            ? profileSnap.data()
            : {};

        startRoomListener();

    } catch (error) {
        console.error("Erro ao iniciar sala:", error);

        setNotice("Não foi possível carregar seu perfil.");
    }
});

/* =========================================
   LIMPEZA
========================================= */

window.addEventListener("beforeunload", () => {
    if (stopRoomListener) stopRoomListener();
    if (stopChatListener) stopChatListener();

    if (relogioEdicao) {
        window.clearInterval(relogioEdicao);
    }
});
