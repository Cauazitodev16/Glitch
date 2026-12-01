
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
    getDocs,
    setDoc,
    updateDoc,
    addDoc,
    runTransaction,
    writeBatch,
    query,
    where,
    onSnapshot,
    orderBy,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import { inicializarChamadas } from "./chamadas.js";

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

const TEMPO_EDICAO = 15 * 60 * 1000;
const MENSAGEM_EXCLUIDA = "Esta mensagem foi excluída.";
const AVATAR_PADRAO_FUNDO = "#343944";

// Elementos da página
const userSearch = document.getElementById("userSearch");
const searchResults = document.getElementById("searchResults");
const conversationList = document.getElementById("conversationList");
const chatEmpty = document.getElementById("chatEmpty");
const chatActive = document.getElementById("chatActive");
const chatContainer = document.querySelector(".chat-container");
const chatAvatar = document.getElementById("chatAvatar");
const chatName = document.getElementById("chatName");
const messagesList = document.getElementById("messagesList");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const sendMessageBtn = document.getElementById("sendMessageBtn");
const messageStatus = document.getElementById("messageStatus");
const blockedNotice = document.getElementById("blockedNotice");
const backToConversations = document.getElementById("backToConversations");
const requestSection = document.getElementById("requestSection");
const requestList = document.getElementById("requestList");
const requestCount = document.getElementById("requestCount");

let currentUser = null;
let currentUserName = "Jogador";
let currentUserPhoto = "";
let publicPlayers = [];
let conversations = [];
let activeConversationId = null;
let activePlayer = null;
let unsubscribeConversations = null;
let unsubscribeMessages = null;
let conversaIndisponivel = false;
let bloqueioCache = new Map();
let numeroRenderConversas = 0;
let numeroPesquisa = 0;
let unsubscribeRequests = null;

function imagemSegura(url) {
    if (typeof url !== "string" || !url.trim()) return "";

    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
        return "";
    }
}

function nomeDoJogador(data = {}) {
    return data.displayName || data.name || "Jogador";
}

function fotoDoJogador(data = {}) {
    return imagemSegura(data.photoURL || "");
}

// Avatar padrão usa a inicial.
// A silhueta branca é reservada a bloqueios confirmados.
function criarAvatarData(nome = "Jogador", bloqueado = false) {
    let desenho;

    if (bloqueado) {
        desenho = `
            <circle cx="50" cy="35" r="18" fill="#fff"/>
            <path d="M15 91c2-22 16-34 35-34s33 12 35 34" fill="#fff"/>
        `;
    } else {
        const inicial = String(nome || "J")
            .trim()
            .charAt(0)
            .toLocaleUpperCase("pt-BR") || "J";

        desenho = `<text x="50" y="63" text-anchor="middle" font-family="Arial,sans-serif" font-size="43" font-weight="700" fill="#fff">${inicial.replace(/[&<>"']/g, "")}</text>`;
    }

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
            <rect width="100" height="100" rx="50" fill="${bloqueado ? "#292d36" : AVATAR_PADRAO_FUNDO}"/>
            ${desenho}
        </svg>
    `;

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function configurarImagem(img, url, nome, bloqueado = false) {
    img.alt = bloqueado ? "Usuário bloqueado" : `Foto de ${nome}`;

    img.src = bloqueado
        ? criarAvatarData(nome, true)
        : (imagemSegura(url) || criarAvatarData(nome, false));

    img.onerror = () => {
        img.onerror = null;
        img.src = criarAvatarData(nome, bloqueado);
    };
}

function criarAvatar(url, nome, bloqueado = false) {
    const img = document.createElement("img");
    configurarImagem(img, url, nome, bloqueado);
    return img;
}

function erroDePermissao(error) {
    return error?.code === "permission-denied" ||
        error?.code === "unauthenticated";
}

async function usuarioBloqueado(uid, atualizar = false) {
    if (!currentUser || !uid) return false;

    if (!atualizar && bloqueioCache.has(uid)) {
        return bloqueioCache.get(uid);
    }

    try {
        const referencia = doc(
            db,
            "users",
            currentUser.uid,
            "blocked",
            uid
        );

        const resultado = await getDoc(referencia);
        const bloqueado = resultado.exists();

        bloqueioCache.set(uid, bloqueado);

        return bloqueado;
    } catch (error) {
        console.error("Não foi possível verificar o bloqueio:", error);
        return false;
    }
}

function mostrarConversaIndisponivel(bloqueado = false) {
    conversaIndisponivel = true;

    blockedNotice.hidden = false;
    messageForm.classList.add("blocked");
    messageInput.disabled = true;
    sendMessageBtn.disabled = true;

    if (activePlayer) {
        configurarImagem(
            chatAvatar,
            activePlayer.photoURL,
            activePlayer.name,
            bloqueado
        );
    }

    messagesList.replaceChildren();

    const aviso = document.createElement("p");
    aviso.className = "empty-state";

    aviso.textContent = bloqueado
        ? "Você bloqueou este jogador. Desbloqueie-o para voltar a conversar."
        : "As mensagens desta conversa não estão disponíveis no momento.";

    messagesList.appendChild(aviso);
    messageStatus.textContent = "";
}

function liberarConversa() {
    conversaIndisponivel = false;

    blockedNotice.hidden = true;
    messageForm.classList.remove("blocked");
    messageInput.disabled = false;
    sendMessageBtn.disabled = false;

    if (activePlayer) {
        configurarImagem(
            chatAvatar,
            activePlayer.photoURL,
            activePlayer.name,
            false
        );
    }
}

async function carregarDadosDoUsuario() {
    const userSnap = await getDoc(
        doc(db, "users", currentUser.uid)
    );

    if (!userSnap.exists()) {
        throw new Error("Perfil do usuário não encontrado.");
    }

    const data = userSnap.data();

    currentUserName = nomeDoJogador(data);
    currentUserPhoto = fotoDoJogador(data);
}

async function carregarJogadores() {
    const snapshot = await getDocs(collection(db, "publicUsers"));

    publicPlayers = snapshot.docs
        .filter(item => item.id !== currentUser.uid)
        .map(item => ({
            uid: item.id,
            ...item.data()
        }));
}

async function pesquisarJogadores() {
    const pesquisaAtual = ++numeroPesquisa;
    const termo = userSearch.value.trim().toLocaleLowerCase("pt-BR");

    searchResults.replaceChildren();

    if (termo.length < 2) {
        searchResults.classList.remove("visible");
        return;
    }

    searchResults.classList.add("visible");

    const encontrados = publicPlayers
        .filter(player =>
            nomeDoJogador(player)
                .toLocaleLowerCase("pt-BR")
                .includes(termo)
        )
        .slice(0, 10);

    if (!encontrados.length) {
        const mensagem = document.createElement("p");
        mensagem.className = "empty-state";
        mensagem.textContent = "Nenhum jogador encontrado.";

        searchResults.appendChild(mensagem);
        return;
    }

    const resultados = await Promise.all(
        encontrados.map(async player => ({
            player,
            bloqueado: await usuarioBloqueado(player.uid)
        }))
    );

    if (
        pesquisaAtual !== numeroPesquisa ||
        userSearch.value.trim().toLocaleLowerCase("pt-BR") !== termo
    ) {
        return;
    }

    searchResults.replaceChildren();

    resultados.forEach(({ player, bloqueado }) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "search-user";

        button.appendChild(
            criarAvatar(
                player.photoURL,
                nomeDoJogador(player),
                bloqueado
            )
        );

        const info = document.createElement("span");

        const nome = document.createElement("strong");
        nome.textContent = nomeDoJogador(player);

        const plataforma = document.createElement("small");
        plataforma.textContent = player.platform || "Jogador do Glitch";

        info.append(nome, plataforma);
        button.appendChild(info);

        button.addEventListener("click", () => iniciarConversa(player));

        searchResults.appendChild(button);
    });
}

function criarIdConversa(uid1, uid2) {
    return [uid1, uid2].sort().join("__");
}


async function iniciarConversa(player) {
    if (!currentUser || !player?.uid || player.uid === currentUser.uid) {
        return;
    }

    if (await usuarioBloqueado(player.uid, true)) {
        messageStatus.textContent =
            "Você bloqueou este jogador. Desbloqueie-o para iniciar uma conversa.";
        return;
    }

    const conversationId = criarIdConversa(
        currentUser.uid,
        player.uid
    );

    const conversationRef = doc(db, "conversations", conversationId);
    const requestRef = doc(db, "messageRequests", conversationId);

    try {
        // Se já existe uma conversa, ela continua funcionando normalmente.
        const conversationSnap = await getDoc(conversationRef);

        if (conversationSnap.exists()) {
            const conversation = {
                id: conversationId,
                ...conversationSnap.data()
            };

            userSearch.value = "";
            searchResults.classList.remove("visible");

            abrirConversa(conversation, player);
            return;
        }

        const resultado = await runTransaction(db, async transaction => {
            const requestSnap = await transaction.get(requestRef);

            if (!requestSnap.exists()) {
                transaction.set(requestRef, {
                    conversationId,
                    senderId: currentUser.uid,
                    receiverId: player.uid,
                    senderName: currentUserName,
                    senderPhoto: currentUserPhoto,
                    receiverName: nomeDoJogador(player),
                    receiverPhoto: fotoDoJogador(player),
                    status: "pending",
                    createdAt: serverTimestamp()
                });

                return "sent";
            }

            const request = requestSnap.data();

            if (request.status === "pending") {
                return request.senderId === currentUser.uid
                    ? "already-sent"
                    : "incoming";
            }

            if (request.status === "accepted") {
                return "accepted";
            }

            // Se a solicitação foi recusada, permite uma nova tentativa.
            // Se o destinatário anterior iniciar agora, os papéis são invertidos.
            transaction.update(requestRef, {
                senderId: currentUser.uid,
                receiverId: player.uid,
                senderName: currentUserName,
                senderPhoto: currentUserPhoto,
                receiverName: nomeDoJogador(player),
                receiverPhoto: fotoDoJogador(player),
                status: "pending",
                createdAt: serverTimestamp()
            });

            return "resent";
        });

        userSearch.value = "";
        searchResults.classList.remove("visible");

        if (resultado === "sent" || resultado === "resent") {
            messageStatus.textContent =
                "Solicitação enviada! Aguarde a aceitação para conversar.";
        } else if (resultado === "already-sent") {
            messageStatus.textContent =
                "Sua solicitação já está aguardando aceitação.";
        } else if (resultado === "incoming") {
            messageStatus.textContent =
                "Este jogador já enviou uma solicitação para você. Confira as solicitações recebidas.";
        } else if (resultado === "accepted") {
            const snap = await getDoc(conversationRef);

            if (snap.exists()) {
                abrirConversa({
                    id: conversationId,
                    ...snap.data()
                }, player);
            } else {
                messageStatus.textContent =
                    "A solicitação foi aceita, mas a conversa ainda não está disponível.";
            }
        }

    } catch (error) {
        console.error("Erro ao iniciar solicitação:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível enviar a solicitação. Verifique as regras do Firestore e os bloqueios."
            : "Não foi possível enviar a solicitação. Tente novamente.";
    }
}


async function abrirConversa(conversation, player = null) {
    if (unsubscribeMessages) {
        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    activeConversationId = conversation.id;

    const otherUid = conversation.members?.find(
        uid => uid !== currentUser.uid
    );

    if (!otherUid) return;

    const otherPlayer = player ||
        publicPlayers.find(item => item.uid === otherUid);

    const nome = conversation.memberNames?.[otherUid] ||
        (otherPlayer ? nomeDoJogador(otherPlayer) : "Jogador");

    const foto = conversation.memberPhotos?.[otherUid] ||
        (otherPlayer ? fotoDoJogador(otherPlayer) : "");

    activePlayer = {
        uid: otherUid,
        name: nome,
        photoURL: imagemSegura(foto)
    };

    chatName.textContent = nome;
    chatName.classList.add("profile-link");
    chatName.title = "Abrir perfil do jogador";
    chatName.setAttribute("role", "link");
    chatName.tabIndex = 0;

    chatAvatar.classList.add("profile-link");
    chatAvatar.title = "Abrir perfil do jogador";
    chatAvatar.style.cursor = "pointer";

    const abrirPerfil = () => {
        if (!activePlayer?.uid) return;

        window.location.href =
            `perfil-publico.html?uid=${encodeURIComponent(activePlayer.uid)}`;
    };

    chatName.onclick = abrirPerfil;

    chatName.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            abrirPerfil();
        }
    };

    chatAvatar.onclick = abrirPerfil;

    configurarImagem(
        chatAvatar,
        activePlayer.photoURL,
        nome,
        false
    );

    chatEmpty.hidden = true;
    chatActive.hidden = false;
    chatContainer.classList.add("mobile-chat-open");

    messageStatus.textContent = "";
    messagesList.replaceChildren();

    const bloqueado = await usuarioBloqueado(otherUid, true);

    if (activeConversationId !== conversation.id) return;

    if (bloqueado) {
        mostrarConversaIndisponivel(true);
        renderizarConversas();
        return;
    }

    liberarConversa();
    carregarMensagens(conversation.id);
    renderizarConversas();
}

function formatarHorario(timestamp) {
    if (!timestamp?.toDate) return "";

    return timestamp.toDate().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function podeEditarMensagem(message) {
    if (message.senderId !== currentUser.uid || message.deleted) {
        return false;
    }

    if (!message.createdAt?.toDate) return false;

    return Date.now() - message.createdAt.toDate().getTime()
        <= TEMPO_EDICAO;
}

function criarBotaoAcao(texto, classe, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = texto;
    button.className = classe;

    button.addEventListener("click", callback);

    return button;
}
// JANELA PERSONALIZADA DO GLITCH
function abrirModalGlitch({
    titulo,
    descricao,
    textoInicial = "",
    textoConfirmar = "Confirmar",
    perigo = false,
    edicao = false
}) {
    return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.className = "glitch-modal-overlay";

        const modal = document.createElement("div");
        modal.className = "glitch-modal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "glitchModalTitle");

        const header = document.createElement("div");
        header.className = "glitch-modal-header";

        const tituloElemento = document.createElement("h2");
        tituloElemento.id = "glitchModalTitle";
        tituloElemento.textContent = titulo;

        const descricaoElemento = document.createElement("p");
        descricaoElemento.textContent = descricao;

        header.append(tituloElemento, descricaoElemento);

        modal.appendChild(header);

        let textarea = null;

        if (edicao) {
            const campoContainer = document.createElement("div");
            campoContainer.className = "glitch-modal-field";

            textarea = document.createElement("textarea");
            textarea.className = "glitch-modal-textarea";
            textarea.value = textoInicial;
            textarea.maxLength = 2000;
            textarea.rows = 5;
            textarea.setAttribute("aria-label", "Texto da mensagem");

            const contador = document.createElement("span");
            contador.className = "glitch-modal-counter";
            contador.textContent = `${textarea.value.length}/2000`;

            textarea.addEventListener("input", () => {
                contador.textContent = `${textarea.value.length}/2000`;
            });

            campoContainer.append(textarea, contador);
            modal.appendChild(campoContainer);
        }

        const footer = document.createElement("div");
        footer.className = "glitch-modal-footer";

        const cancelar = document.createElement("button");
        cancelar.type = "button";
        cancelar.className = "glitch-modal-cancel";
        cancelar.textContent = "Cancelar";

        const confirmar = document.createElement("button");
        confirmar.type = "button";
        confirmar.className = perigo
            ? "glitch-modal-confirm danger"
            : "glitch-modal-confirm";

        confirmar.textContent = textoConfirmar;

        footer.append(cancelar, confirmar);
        modal.appendChild(footer);
        overlay.appendChild(modal);

        document.body.appendChild(overlay);

        let finalizado = false;

        function fechar(resultado) {
            if (finalizado) return;

            finalizado = true;

            document.removeEventListener("keydown", teclaEscape);
            overlay.remove();

            resolve(resultado);
        }

        function teclaEscape(event) {
            if (event.key === "Escape") {
                fechar(null);
            }
        }

        cancelar.addEventListener("click", () => fechar(null));

        confirmar.addEventListener("click", () => {
            fechar(edicao ? textarea.value : true);
        });

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                fechar(null);
            }
        });

        document.addEventListener("keydown", teclaEscape);

        if (textarea) {
            textarea.focus();
            textarea.setSelectionRange(
                textarea.value.length,
                textarea.value.length
            );
        } else {
            cancelar.focus();
        }
    });
}
// EXCLUIR MENSAGEM
async function excluirMensagem(messageId, message) {
    if (
        !currentUser ||
        !activeConversationId ||
        message.senderId !== currentUser.uid ||
        message.deleted
    ) {
        return;
    }

    const confirmado = await abrirModalGlitch({
    titulo: "Excluir mensagem",
    descricao: "Tem certeza de que deseja excluir esta mensagem? Ela deixará de aparecer normalmente na conversa.",
    textoConfirmar: "Excluir",
    perigo: true
});

if (!confirmado) return;

    const conversationId = activeConversationId;

    const messageRef = doc(
        db,
        "conversations",
        conversationId,
        "messages",
        messageId
    );

    const conversationRef = doc(
        db,
        "conversations",
        conversationId
    );

    try {
        // Exclui logicamente a mensagem.
        await updateDoc(messageRef, {
            deleted: true,
            deletedAt: serverTimestamp()
        });

        messageStatus.textContent = "Mensagem excluída.";

        // Atualiza a prévia somente se ela ainda apontar para esta mensagem.
        try {
            const conversationSnap = await getDoc(conversationRef);

            if (
                conversationSnap.exists() &&
                conversationSnap.data().lastMessageId === messageId
            ) {
                await updateDoc(conversationRef, {
                    lastMessage: MENSAGEM_EXCLUIDA,
                    lastMessageAt: serverTimestamp()
                });
            }
        } catch (previewError) {
            console.error(
                "Mensagem excluída, mas houve erro ao atualizar a prévia:",
                previewError
            );

            messageStatus.textContent =
                "Mensagem excluída, mas não foi possível atualizar a prévia.";
        }

    } catch (error) {
        console.error("Erro ao excluir mensagem:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "O Firestore negou a exclusão. Verifique as regras de mensagens."
            : "Não foi possível excluir a mensagem. Tente novamente.";
    }
}

function renderizarMensagem(messageDoc) {
    const message = messageDoc.data();
    const messageId = messageDoc.id;

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";

    const minhaMensagem = message.senderId === currentUser.uid;

    if (minhaMensagem) {
        bubble.classList.add("mine");
    }

    if (message.deleted) {
        bubble.classList.add("deleted-message");

        const texto = document.createElement("p");
        texto.textContent = MENSAGEM_EXCLUIDA;

        const time = document.createElement("time");
        time.textContent = formatarHorario(message.createdAt);

        bubble.append(texto, time);

        return bubble;
    }

    const text = document.createElement("p");
    text.textContent = message.text || "";

    const time = document.createElement("time");
    time.textContent = formatarHorario(message.createdAt);

    bubble.append(text, time);

    if (message.editedAt) {
        const edited = document.createElement("span");
        edited.className = "edited-label";
        edited.textContent = "Editada";

        bubble.appendChild(edited);
    }

    if (minhaMensagem) {
        const actions = document.createElement("div");
        actions.className = "message-actions";

        if (podeEditarMensagem(message)) {
            actions.appendChild(
                criarBotaoAcao(
                    "Editar",
                    "edit-message",
                    () => editarMensagem(messageId, message)
                )
            );
        }

        actions.appendChild(
            criarBotaoAcao(
                "Excluir",
                "delete-message",
                () => excluirMensagem(messageId, message)
            )
        );

        bubble.appendChild(actions);
    }

    return bubble;
}

function carregarMensagens(conversationId) {
    if (unsubscribeMessages) {
        unsubscribeMessages();
    }

    messagesList.replaceChildren();

    const messagesRef = collection(
        db,
        "conversations",
        conversationId,
        "messages"
    );

    const messagesQuery = query(
        messagesRef,
        orderBy("createdAt", "asc")
    );

    unsubscribeMessages = onSnapshot(
        messagesQuery,
        snapshot => {
            if (activeConversationId !== conversationId) return;

            liberarConversa();
            messagesList.replaceChildren();

            if (snapshot.empty) {
                const empty = document.createElement("p");
                empty.className = "empty-state";
                empty.textContent = "Esta conversa ainda não tem mensagens.";

                messagesList.appendChild(empty);
                return;
            }

            snapshot.forEach(messageDoc => {
                messagesList.appendChild(
                    renderizarMensagem(messageDoc)
                );
            });

            messagesList.scrollTop = messagesList.scrollHeight;
        },
        error => {
            console.error("Erro ao carregar mensagens:", error);

            if (activeConversationId !== conversationId) return;

            if (erroDePermissao(error)) {
                mostrarConversaIndisponivel(false);
            } else {
                messageStatus.textContent =
                    "Não foi possível carregar as mensagens.";
            }
        }
    );
}

// ENVIAR MENSAGEM
// ENVIAR MENSAGEM
messageForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (
        !currentUser ||
        !activeConversationId ||
        conversaIndisponivel
    ) {
        return;
    }

    const texto = messageInput.value.trim();

    if (!texto) return;

    if (texto.length > 2000) {
        messageStatus.textContent =
            "A mensagem ultrapassou o limite permitido.";

        return;
    }

    sendMessageBtn.disabled = true;
    messageStatus.textContent = "";

    try {
        const conversationId = activeConversationId;
        const recipientId = activePlayer?.uid;

        const messagesRef = collection(
            db,
            "conversations",
            conversationId,
            "messages"
        );

        const messageRef = doc(messagesRef);

        const conversationRef = doc(
            db,
            "conversations",
            conversationId
        );

        // PRIMEIRO: salva a mensagem e atualiza a conversa.
        const batch = writeBatch(db);

        batch.set(messageRef, {
            text: texto,
            senderId: currentUser.uid,
            createdAt: serverTimestamp()
        });

        batch.update(conversationRef, {
            lastMessage: texto,
            lastSenderId: currentUser.uid,
            lastMessageId: messageRef.id,
            lastMessageAt: serverTimestamp()
        });

        await batch.commit();

        // A mensagem já foi enviada com sucesso.
        messageInput.value = "";
        messageInput.focus();

        // SEGUNDO: tenta criar a notificação separadamente.
        // Se falhar, não desfaz nem prejudica a mensagem enviada.
        if (recipientId && recipientId !== currentUser.uid) {
            try {
                const notificationRef = doc(
                    db,
                    "notifications",
                    recipientId,
                    "items",
                    messageRef.id
                );

                await setDoc(notificationRef, {
                    type: "message",
                    title: `${currentUserName} enviou uma mensagem`,
                    body: texto,
                    senderId: currentUser.uid,
                    conversationId,
                    read: false,
                    createdAt: serverTimestamp()
                });

            } catch (notificationError) {
                console.error(
                    "Mensagem enviada, mas a notificação não foi criada:",
                    notificationError
                );
            }
        }

    } catch (error) {
        console.error("Erro ao enviar mensagem:", error);

        if (erroDePermissao(error)) {
            mostrarConversaIndisponivel(false);
        } else {
            messageStatus.textContent =
                "Não foi possível enviar a mensagem. Tente novamente.";
        }
    } finally {
        sendMessageBtn.disabled = conversaIndisponivel;
    }
});

// EDITAR MENSAGEM
async function editarMensagem(messageId, message) {
    if (!podeEditarMensagem(message)) {
        messageStatus.textContent =
            "O prazo de 15 minutos para editar esta mensagem terminou.";
        return;
    }

    const novoTexto = await abrirModalGlitch({
    titulo: "Editar mensagem",
    descricao: "Faça as alterações desejadas na sua mensagem.",
    textoInicial: message.text || "",
    textoConfirmar: "Salvar alterações",
    edicao: true
});

if (novoTexto === null) return;

    const texto = novoTexto.trim();

    if (!texto) {
        messageStatus.textContent =
            "A mensagem não pode ficar vazia.";
        return;
    }

    if (texto.length > 2000) {
        messageStatus.textContent =
            "A mensagem ultrapassou o limite de 2000 caracteres.";
        return;
    }

    if (texto === message.text) return;

    const conversationId = activeConversationId;

    try {
        const messageRef = doc(
            db,
            "conversations",
            conversationId,
            "messages",
            messageId
        );

        await updateDoc(messageRef, {
            text: texto,
            edited: true,
            editedAt: serverTimestamp()
        });

        messageStatus.textContent = "Mensagem editada.";

        // Atualiza a prévia da conversa separadamente.
        try {
            const conversationRef = doc(
                db,
                "conversations",
                conversationId
            );

            const conversationSnap = await getDoc(conversationRef);

            if (
                conversationSnap.exists() &&
                conversationSnap.data().lastMessageId === messageId
            ) {
                await updateDoc(conversationRef, {
                    lastMessage: texto,
                    lastMessageAt: serverTimestamp()
                });
            }
        } catch (previewError) {
            console.warn(
                "A mensagem foi editada, mas a prévia não foi atualizada:",
                previewError
            );
        }

    } catch (error) {
        console.error("Erro ao editar mensagem:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível editar. Verifique se o prazo de 15 minutos terminou ou se as regras do Firestore foram publicadas."
            : "Não foi possível editar a mensagem. Tente novamente.";
    }
}

// CARREGAR CONVERSAS INDIVIDUALMENTE
// Cada conversa usa o ID formado pelos dois UIDs em ordem alfabética.
async function carregarConversas() {
    conversations = [];

    const resultados = await Promise.all(
        publicPlayers.map(async player => {
            const conversationId = criarIdConversa(
                currentUser.uid,
                player.uid
            );

            try {
                const conversationSnap = await getDoc(
                    doc(db, "conversations", conversationId)
                );

                if (!conversationSnap.exists()) {
                    return null;
                }

                const data = conversationSnap.data();

                if (
                    !Array.isArray(data.members) ||
                    !data.members.includes(currentUser.uid)
                ) {
                    return null;
                }

                return {
                    id: conversationSnap.id,
                    ...data
                };

            } catch (error) {
                if (!erroDePermissao(error)) {
                    console.warn(
                        `Não foi possível carregar a conversa com ${player.uid}:`,
                        error
                    );
                }

                return null;
            }
        })
    );

    conversations = resultados
        .filter(Boolean)
        .sort((a, b) => {
            const dataA = a.lastMessageAt?.toDate
                ? a.lastMessageAt.toDate().getTime()
                : 0;

            const dataB = b.lastMessageAt?.toDate
                ? b.lastMessageAt.toDate().getTime()
                : 0;

            return dataB - dataA;
        });

    await renderizarConversas();
}

async function renderizarConversas() {
    const renderId = ++numeroRenderConversas;

    conversationList.replaceChildren();

    if (!conversations.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";

        empty.textContent =
            "Você ainda não tem conversas. Pesquise um jogador para começar.";

        conversationList.appendChild(empty);
        return;
    }

    const itens = await Promise.all(
        conversations.map(async conversation => {
            const otherUid = conversation.members?.find(
                uid => uid !== currentUser.uid
            );

            const player = publicPlayers.find(
                item => item.uid === otherUid
            );

            const name = conversation.memberNames?.[otherUid] ||
                (player ? nomeDoJogador(player) : "Jogador");

            const photo = conversation.memberPhotos?.[otherUid] ||
                (player ? fotoDoJogador(player) : "");

            return {
                conversation,
                player,
                otherUid,
                name,
                photo,
                bloqueado: await usuarioBloqueado(otherUid)
            };
        })
    );

    if (renderId !== numeroRenderConversas) return;

    conversationList.replaceChildren();

    itens.forEach(({
        conversation,
        player,
        name,
        photo,
        bloqueado
    }) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "conversation-item";

        if (conversation.id === activeConversationId) {
            button.classList.add("selected");
        }

        button.appendChild(
            criarAvatar(photo, name, bloqueado)
        );

        const info = document.createElement("div");
        info.className = "conversation-info";

        const title = document.createElement("strong");
        title.textContent = name;

        const preview = document.createElement("p");

        if (bloqueado) {
            preview.textContent = "Conversa indisponível";
        } else {
            const prefix = conversation.lastSenderId === currentUser.uid
                ? "Você: "
                : "";

            preview.textContent =
                prefix + (conversation.lastMessage || "Comece uma conversa");
        }

        info.append(title, preview);
        button.appendChild(info);

        button.addEventListener(
            "click",
            () => abrirConversa(conversation, player)
        );

        conversationList.appendChild(button);
    });
}


function inicializarSolicitacoes() {
    if (unsubscribeRequests) {
        unsubscribeRequests();
    }

    const requestsQuery = query(
        collection(db, "messageRequests"),
        where("receiverId", "==", currentUser.uid)
    );

    unsubscribeRequests = onSnapshot(
        requestsQuery,
        snapshot => {
            const pendentes = snapshot.docs.filter(
                item => item.data().status === "pending"
            );

            renderizarSolicitacoes(pendentes);
        },
        error => {
            console.error("Erro ao carregar solicitações:", error);

            requestList.textContent =
                "Não foi possível carregar as solicitações.";
        }
    );
}

function renderizarSolicitacoes(requests) {
    requestList.replaceChildren();

    requestCount.textContent = String(requests.length);
    requestSection.hidden = requests.length === 0;

    requests.forEach(requestDoc => {
        const request = requestDoc.data();

        const item = document.createElement("article");
        item.className = "request-item";

        const user = document.createElement("div");
        user.className = "request-user";

        user.appendChild(
            criarAvatar(
                request.senderPhoto,
                request.senderName
            )
        );

        const info = document.createElement("div");
        info.className = "request-user-info";

        const name = document.createElement("strong");
        name.textContent = request.senderName || "Jogador";

        const description = document.createElement("small");
        description.textContent = "Deseja conversar com você";

        info.append(name, description);
        user.appendChild(info);

        const actions = document.createElement("div");
        actions.className = "request-actions";

        const acceptButton = criarBotaoAcao(
            "Aceitar",
            "request-accept",
            () => aceitarSolicitacao(requestDoc)
        );

        const rejectButton = criarBotaoAcao(
            "Recusar",
            "request-reject",
            () => recusarSolicitacao(requestDoc)
        );

        const blockButton = criarBotaoAcao(
            "Bloquear jogador",
            "request-block",
            () => bloquearSolicitante(requestDoc)
        );

        actions.append(
            acceptButton,
            rejectButton,
            blockButton
        );

        item.append(user, actions);
        requestList.appendChild(item);
    });
}

async function aceitarSolicitacao(requestDoc) {
    if (!currentUser) return;

    const requestRef = requestDoc.ref;
    const request = requestDoc.data();

    if (
        request.receiverId !== currentUser.uid ||
        request.status !== "pending"
    ) {
        return;
    }

    const conversationId = request.conversationId;

    const conversationRef = doc(
        db,
        "conversations",
        conversationId
    );

    try {
        await runTransaction(db, async transaction => {
            const requestSnap = await transaction.get(requestRef);
            const conversationSnap = await transaction.get(conversationRef);

            if (
                !requestSnap.exists() ||
                requestSnap.data().status !== "pending" ||
                requestSnap.data().receiverId !== currentUser.uid
            ) {
                throw new Error("Esta solicitação não está mais pendente.");
            }

            const data = requestSnap.data();

            const members = [
                data.senderId,
                data.receiverId
            ];

            const memberNames = {
                [data.senderId]: data.senderName,
                [data.receiverId]: data.receiverName
            };

            const memberPhotos = {
                [data.senderId]: data.senderPhoto,
                [data.receiverId]: data.receiverPhoto
            };

            if (!conversationSnap.exists()) {
                transaction.set(conversationRef, {
                    members,
                    memberNames,
                    memberPhotos,
                    lastMessage: "",
                    lastSenderId: "",
                    lastMessageId: "",
                    lastMessageAt: serverTimestamp(),
                    createdAt: serverTimestamp()
                });
            }

            transaction.update(requestRef, {
                status: "accepted",
                updatedAt: serverTimestamp()
            });
        });

        const conversationSnap = await getDoc(conversationRef);

        if (!conversationSnap.exists()) {
            throw new Error("A conversa não foi encontrada.");
        }

        const conversation = {
            id: conversationId,
            ...conversationSnap.data()
        };

        const player = {
            uid: request.senderId,
            name: request.senderName,
            displayName: request.senderName,
            photoURL: request.senderPhoto
        };

        const indice = conversations.findIndex(
            item => item.id === conversationId
        );

        if (indice >= 0) {
            conversations[indice] = conversation;
        } else {
            conversations.push(conversation);
        }

        await renderizarConversas();
        abrirConversa(conversation, player);

        messageStatus.textContent =
            "Solicitação aceita! Agora vocês podem conversar.";

    } catch (error) {
        console.error("Erro ao aceitar solicitação:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível aceitar. Verifique as regras do Firestore."
            : error.message || "Não foi possível aceitar a solicitação.";
    }
}

async function recusarSolicitacao(requestDoc) {
    const request = requestDoc.data();

    if (
        request.receiverId !== currentUser.uid ||
        request.status !== "pending"
    ) {
        return;
    }

    const confirmado = await abrirModalGlitch({
        titulo: "Recusar solicitação",
        descricao: `Deseja recusar a solicitação de ${request.senderName || "este jogador"}?`,
        textoConfirmar: "Recusar",
        perigo: true
    });

    if (!confirmado) return;

    try {
        await updateDoc(requestDoc.ref, {
            status: "rejected",
            updatedAt: serverTimestamp()
        });
    } catch (error) {
        console.error("Erro ao recusar solicitação:", error);

        messageStatus.textContent =
            "Não foi possível recusar a solicitação.";
    }
}

async function bloquearSolicitante(requestDoc) {
    const request = requestDoc.data();

    if (
        request.receiverId !== currentUser.uid ||
        request.status !== "pending"
    ) {
        return;
    }

    const confirmado = await abrirModalGlitch({
        titulo: "Bloquear jogador",
        descricao: `Deseja bloquear ${request.senderName || "este jogador"}? Ele não poderá iniciar novas conversas com você.`,
        textoConfirmar: "Bloquear",
        perigo: true
    });

    if (!confirmado) return;

    try {
        const blockedRef = doc(
            db,
            "users",
            currentUser.uid,
            "blocked",
            request.senderId
        );

        const jaBloqueado = await getDoc(blockedRef);

        const batch = writeBatch(db);

        if (!jaBloqueado.exists()) {
            batch.set(blockedRef, {
                uid: request.senderId,
                createdAt: serverTimestamp()
            });
        }

        batch.update(requestDoc.ref, {
            status: "rejected",
            updatedAt: serverTimestamp()
        });

        await batch.commit();

        bloqueioCache.set(request.senderId, true);

        messageStatus.textContent =
            "Jogador bloqueado com sucesso.";

        await renderizarConversas();

    } catch (error) {
        console.error("Erro ao bloquear jogador:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível bloquear. Verifique as regras do Firestore."
            : "Não foi possível bloquear este jogador.";
    }
}


// PESQUISA
userSearch.addEventListener("input", pesquisarJogadores);

document.addEventListener("click", event => {
    if (!event.target.closest(".user-search")) {
        searchResults.classList.remove("visible");
    }
});

// VOLTAR PARA A LISTA DE CONVERSAS
backToConversations.addEventListener("click", () => {
    chatContainer.classList.remove("mobile-chat-open");
});

// AUTENTICAÇÃO E INICIALIZAÇÃO
// AUTENTICAÇÃO E INICIALIZAÇÃO
// AUTENTICAÇÃO E INICIALIZAÇÃO
onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    currentUser = user;

    try {
        console.log("1 - Carregando perfil");
        await carregarDadosDoUsuario();

        console.log("2 - Carregando jogadores");
        await carregarJogadores();

        console.log("3 - Carregando conversas");
        await carregarConversas();

        console.log("4 - Inicializando chamadas");

        console.log("4 - Carregando solicitações");
        inicializarSolicitacoes();

        inicializarChamadas({
            auth,
            db,

            getConversaAtiva: () => {
                if (!activeConversationId || !activePlayer) {
                    return null;
                }

                return {
                    id: activeConversationId,
                    participantId: activePlayer.uid,
                    participantName: activePlayer.name
                };
            }
        });

        console.log("5 - Inicializando notificações");

        inicializarChamadas({
    auth,
    db,
    getConversaAtiva: () => {
        if (!activeConversationId || !activePlayer) {
            return null;
        }

        return {
            id: activeConversationId,
            participantId: activePlayer.uid,
            participantName: activePlayer.name
        };
    }
});

        console.log("Inicialização concluída.");

    } catch (error) {
        console.error("Erro ao inicializar mensagens:", error);

        conversationList.textContent =
            `Erro ao carregar: ${error.code || error.message}`;
    }
});

// LIMPEZA DOS LISTENERS
window.addEventListener("beforeunload", () => {
    if (unsubscribeConversations) {
        unsubscribeConversations();
    }

    if (unsubscribeMessages) {
        unsubscribeMessages();
    }
});
