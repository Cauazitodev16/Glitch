import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
    getFirestore, doc, getDoc, collection, addDoc, onSnapshot,
    query, orderBy, limit, serverTimestamp, runTransaction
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

const gameNames = {
    valorant: "VALORANT",
    cs2: "COUNTER-STRIKE 2",
    "rocket-league": "ROCKET LEAGUE",
    minecraft: "MINECRAFT",
    outro: "OUTRO JOGO"
};

function setNotice(message) {
    const notice = $("roomNotice");
    if (notice) notice.textContent = message;
}

function escapeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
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
    if (!timestamp || typeof timestamp.toDate !== "function") return "agora";
    return timestamp.toDate().toLocaleTimeString("pt-BR", {
        hour: "2-digit", minute: "2-digit"
    });
}

function renderParticipants(lobby) {
    const list = $("participantList");
    const members = Array.isArray(lobby.members) ? lobby.members : [];
    $("participantCount").textContent = String(members.length);
    $("roomCapacity").textContent = `${members.length} / ${lobby.maxPlayers} jogadores`;

    if (!members.length) {
        list.innerHTML = '<p class="muted-message">Ainda não há participantes nesta sala.</p>';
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
            <div><span class="participant-name">${escapeText(member.name || "Jogador")}</span>
            <span class="participant-role">${member.uid === lobby.ownerUid ? "Criador da sala" : "Participante"}</span></div>
            ${member.uid === lobby.ownerUid ? '<span class="owner-tag">CRIADOR</span>' : ""}
        `;
        list.appendChild(item);
    });
}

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
        const row = document.createElement("article");
        row.className = "chat-message";

        const meta = document.createElement("div");
        meta.className = "message-meta";
        const author = document.createElement("span");
        author.className = "message-author";
        author.textContent = message.senderName || "Jogador";
        const time = document.createElement("time");
        time.className = "message-time";
        time.textContent = formatTime(message.createdAt);
        meta.append(author, time);

        const text = document.createElement("p");
        text.className = "message-text";
        text.textContent = message.text || "";
        row.append(meta, text);
        container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;
}

function startChatListener() {
    if (stopChatListener || !lobbyId) return;
    const messagesRef = collection(db, "lobbies", lobbyId, "messages");
    const messagesQuery = query(messagesRef, orderBy("createdAt", "desc"), limit(100));

    stopChatListener = onSnapshot(messagesQuery, renderMessages, error => {
        console.error("Erro ao acompanhar chat:", error);
        setNotice("Não foi possível carregar o chat. Confira as regras do Firestore.");
    });
}

function startRoomListener() {
    if (stopRoomListener) stopRoomListener();

    stopRoomListener = onSnapshot(roomRef, snapshot => {
        if (!snapshot.exists()) {
            setNotice("Esta sala não existe mais.");
            window.location.replace("lobbies.html");
            return;
        }

        const lobby = snapshot.data();
        const members = Array.isArray(lobby.members) ? lobby.members : [];
        const isMember = members.some(member => member.uid === currentUser.uid);

        if (!isMember) {
            if (saidaEmAndamento) return;
            setNotice("Você não faz parte desta sala. Voltando para os lobbies...");
            window.location.replace("lobbies.html");
            return;
        }

        $("roomGame").textContent = gameNames[lobby.game] || "LOBBY GLITCH";
        $("roomTitle").textContent = lobby.title || "Sala sem nome";
        $("roomDescription").textContent = lobby.description || "Sala criada pela comunidade Glitch.";
        renderParticipants(lobby);
        startChatListener();
    }, error => {
        console.error("Erro ao acompanhar sala:", error);
        setNotice("Não foi possível acessar esta sala. Verifique as permissões do Firestore.");
    });
}

$("chatForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser || !lobbyId || envioEmAndamento) return;

    const input = $("chatInput");
    const text = input.value.trim();
    if (!text) return;

    envioEmAndamento = true;
    $("sendMessageButton").disabled = true;

    try {
        await addDoc(collection(db, "lobbies", lobbyId, "messages"), {
            text,
            senderUid: currentUser.uid,
            senderName: String(currentProfile.name || currentUser.displayName || "Jogador").slice(0, 40),
            createdAt: serverTimestamp()
        });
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
const leaveButtons = [leaveRoomButton, leaveRoomTopButton].filter(Boolean);

async function sairDaSala() {
    if (!currentUser || !lobbyId || saidaEmAndamento) return;

    const confirmar = window.confirm(
        "Tem certeza de que deseja sair desta sala?"
    );

    if (!confirmar) return;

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
            const members = Array.isArray(lobby.members) ? lobby.members : [];
            const souMembro = members.some(member => member.uid === currentUser.uid);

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
        if (leaveRoomButton) leaveRoomButton.textContent = "Sair da sala";
        if (leaveRoomTopButton) leaveRoomTopButton.textContent = "← Sair e voltar aos lobbies";
        setNotice(error.code === "permission-denied"
            ? "O Firebase não permitiu atualizar os participantes. Confira as regras publicadas."
            : "Não foi possível sair da sala. Tente novamente.");
        startRoomListener();
    }
};

leaveButtons.forEach(button => {
    button.addEventListener("click", sairDaSala);
});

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
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        currentProfile = profileSnap.exists() ? profileSnap.data() : {};
        startRoomListener();
    } catch (error) {
        console.error("Erro ao iniciar sala:", error);
        setNotice("Não foi possível carregar seu perfil.");
    }
});

window.addEventListener("beforeunload", () => {
    if (stopRoomListener) stopRoomListener();
    if (stopChatListener) stopChatListener();
});
