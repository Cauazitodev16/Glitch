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
    query,
    where,
    onSnapshot,
    orderBy,
    serverTimestamp,
    runTransaction,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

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

const TEMPO_EDICAO = 15 * 60 * 1000;
const MENSAGEM_EXCLUIDA = "Esta mensagem foi excluída.";

// ELEMENTOS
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

// AVATAR NEUTRO
const avatarNeutro = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="50" fill="#292d36"/>
    <circle cx="50" cy="36" r="18" fill="#ffffff"/>
    <path d="M16 91c2-22 16-34 34-34s32 12 34 34" fill="#ffffff"/>
</svg>
`)}`;

// IMAGEM SEGURA
function imagemSegura(url) {
    if (typeof url !== "string") return "";

    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
        return "";
    }
}

function nomeDoJogador(data) {
    return data.displayName || data.name || "Jogador";
}

function fotoDoJogador(data) {
    return imagemSegura(data.photoURL || "");
}

function criarAvatar(url, nome) {
    const img = document.createElement("img");

    img.alt = `Foto de ${nome}`;
    img.src = fotoDoJogador({ photoURL: url }) ||
        "assets/avatar-padrao.png";

    img.onerror = () => {
        img.src = avatarNeutro;
        img.alt = "Avatar neutro";
    };

    return img;
}

function mostrarConversaIndisponivel() {
    conversaIndisponivel = true;

    blockedNotice.hidden = false;
    messageForm.classList.add("blocked");

    messageInput.disabled = true;
    sendMessageBtn.disabled = true;

    chatAvatar.src = avatarNeutro;
    chatAvatar.alt = "Avatar neutro";

    messagesList.replaceChildren();

    const aviso = document.createElement("p");
    aviso.className = "empty-state";
    aviso.textContent =
        "As mensagens desta conversa não estão disponíveis.";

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
        chatAvatar.src = activePlayer.photoURL ||
            "assets/avatar-padrao.png";

        chatAvatar.alt = `Foto de ${activePlayer.name}`;

        chatAvatar.onerror = () => {
            chatAvatar.src = avatarNeutro;
            chatAvatar.alt = "Avatar neutro";
        };
    }
}

function erroDePermissao(error) {
    return error?.code === "permission-denied" ||
        error?.code === "unauthenticated";
}

// CARREGAR DADOS DO USUÁRIO
async function carregarDadosDoUsuario() {
    const userRef = doc(db, "users", currentUser.uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
        const data = userSnap.data();

        currentUserName = nomeDoJogador(data);
        currentUserPhoto = fotoDoJogador(data);
    }
}

// CARREGAR JOGADORES PÚBLICOS
async function carregarJogadores() {
    const snapshot = await getDocs(collection(db, "publicUsers"));

    publicPlayers = snapshot.docs
        .filter(player => player.id !== currentUser.uid)
        .map(player => ({
            uid: player.id,
            ...player.data()
        }));
}

// PESQUISAR JOGADORES
function pesquisarJogadores() {
    const termo = userSearch.value.trim().toLowerCase();

    searchResults.replaceChildren();

    if (termo.length < 2) {
        searchResults.classList.remove("visible");
        return;
    }

    const encontrados = publicPlayers
        .filter(player => {
            const nome = nomeDoJogador(player).toLowerCase();
            return nome.includes(termo);
        })
        .slice(0, 10);

    searchResults.classList.add("visible");

    if (!encontrados.length) {
        const mensagem = document.createElement("p");
        mensagem.className = "empty-state";
        mensagem.textContent = "Nenhum jogador encontrado.";
        searchResults.appendChild(mensagem);
        return;
    }

    encontrados.forEach(player => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "search-user";

        button.appendChild(
            criarAvatar(player.photoURL, nomeDoJogador(player))
        );

        const info = document.createElement("span");

        const nome = document.createElement("strong");
        nome.textContent = nomeDoJogador(player);

        const plataforma = document.createElement("small");
        plataforma.textContent = player.platform || "Jogador do Glitch";

        info.append(nome, plataforma);
        button.appendChild(info);

        button.addEventListener("click", () => {
            iniciarConversa(player);
        });

        searchResults.appendChild(button);
    });
}

// ID ÚNICO DA CONVERSA
function criarIdConversa(uid1, uid2) {
    return [uid1, uid2].sort().join("__");
}

// INICIAR OU ABRIR CONVERSA
async function iniciarConversa(player) {
    if (!currentUser || !player?.uid) return;
    if (player.uid === currentUser.uid) return;

    const conversationId = criarIdConversa(
        currentUser.uid,
        player.uid
    );

    const conversationRef = doc(db, "conversations", conversationId);

    const members = [
        currentUser.uid,
        player.uid
    ];

    const memberNames = {
        [currentUser.uid]: currentUserName,
        [player.uid]: nomeDoJogador(player)
    };

    const memberPhotos = {
        [currentUser.uid]: currentUserPhoto,
        [player.uid]: fotoDoJogador(player)
    };

    try {
        await runTransaction(db, async transaction => {
            const conversationSnap =
                await transaction.get(conversationRef);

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
        });

        userSearch.value = "";
        searchResults.classList.remove("visible");

        abrirConversa({
            id: conversationId,
            members,
            memberNames,
            memberPhotos
        }, player);

    } catch (error) {
        console.error("Erro ao iniciar conversa:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Esta conversa não está disponível."
            : "Não foi possível iniciar a conversa. Tente novamente.";
    }
}

// ABRIR CONVERSA
function abrirConversa(conversation, player = null) {
    if (unsubscribeMessages) {
        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    activeConversationId = conversation.id;

    const otherUid = conversation.members.find(
        uid => uid !== currentUser.uid
    );

    const otherPlayer = player ||
        publicPlayers.find(item => item.uid === otherUid);

    const nome = conversation.memberNames?.[otherUid] ||
        (otherPlayer ? nomeDoJogador(otherPlayer) : "Jogador");

    const foto = conversation.memberPhotos?.[otherUid] ||
        (otherPlayer ? fotoDoJogador(otherPlayer) : "");

    activePlayer = {
        uid: otherUid,
        name: nome,
        photoURL: foto
    };

    chatName.textContent = nome;
    chatAvatar.src = foto || "assets/avatar-padrao.png";
    chatAvatar.alt = `Foto de ${nome}`;

    chatAvatar.onerror = () => {
        chatAvatar.src = avatarNeutro;
        chatAvatar.alt = "Avatar neutro";
    };

    chatEmpty.hidden = true;
    chatActive.hidden = false;

    chatContainer.classList.add("mobile-chat-open");

    messageStatus.textContent = "";

    liberarConversa();
    carregarMensagens(conversation.id);
    renderizarConversas();
}

// FORMATO DE HORÁRIO
function formatarHorario(timestamp) {
    if (!timestamp?.toDate) return "";

    return timestamp.toDate().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

// VERIFICAR SE AINDA PODE EDITAR
function podeEditarMensagem(message) {
    if (message.senderId !== currentUser.uid) return false;
    if (message.deleted) return false;
    if (!message.createdAt?.toDate) return false;

    const enviadoEm = message.createdAt.toDate().getTime();

    return Date.now() - enviadoEm <= TEMPO_EDICAO;
}

// ATUALIZAR PRÉVIA DA CONVERSA
async function atualizarUltimaMensagem(messageId, novoTexto) {
    const conversationRef = doc(
        db,
        "conversations",
        activeConversationId
    );

    const conversationSnap = await getDoc(conversationRef);

    if (!conversationSnap.exists()) return;

    const conversation = conversationSnap.data();

    if (conversation.lastMessageId !== messageId) return;

    await updateDoc(conversationRef, {
        lastMessage: novoTexto,
        lastMessageAt: serverTimestamp()
    });
}

// CRIAR BOTÃO DE AÇÃO
function criarBotaoAcao(texto, classe, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = texto;
    button.className = classe;

    button.addEventListener("click", callback);

    return button;
}

// EDITAR MENSAGEM
async function editarMensagem(messageId, message) {
    if (!podeEditarMensagem(message)) {
        messageStatus.textContent =
            "O prazo de 15 minutos para editar esta mensagem terminou.";
        return;
    }

    const novoTexto = prompt(
        "Edite sua mensagem:",
        message.text || ""
    );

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

    try {
        const messageRef = doc(
            db,
            "conversations",
            activeConversationId,
            "messages",
            messageId
        );

        const atualizacao = {
            text: texto,
            editedAt: serverTimestamp()
        };

        // Guarda o conteúdo anterior na primeira edição.
        if (!message.originalText) {
            atualizacao.originalText = message.text;
        }

        const batch = writeBatch(db);

        batch.update(messageRef, atualizacao);

        const conversationRef = doc(
            db,
            "conversations",
            activeConversationId
        );

        const conversationSnap = await getDoc(conversationRef);

        if (
            conversationSnap.exists() &&
            conversationSnap.data().lastMessageId === messageId
        ) {
            batch.update(conversationRef, {
                lastMessage: texto,
                lastMessageAt: serverTimestamp()
            });
        }

        await batch.commit();

        messageStatus.textContent = "Mensagem editada.";

    } catch (error) {
        console.error("Erro ao editar mensagem:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível editar. Verifique se o prazo terminou ou se a conversa está indisponível."
            : "Não foi possível editar a mensagem.";
    }
}

// EXCLUIR MENSAGEM
async function excluirMensagem(messageId, message) {
    if (message.senderId !== currentUser.uid) return;
    if (message.deleted) return;

    const confirmar = confirm(
        "Deseja excluir esta mensagem? Ela deixará de aparecer normalmente na conversa."
    );

    if (!confirmar) return;

    try {
        const messageRef = doc(
            db,
            "conversations",
            activeConversationId,
            "messages",
            messageId
        );

        const batch = writeBatch(db);

        batch.update(messageRef, {
            deleted: true,
            deletedAt: serverTimestamp()
        });

        const conversationRef = doc(
            db,
            "conversations",
            activeConversationId
        );

        const conversationSnap = await getDoc(conversationRef);

        if (
            conversationSnap.exists() &&
            conversationSnap.data().lastMessageId === messageId
        ) {
            batch.update(conversationRef, {
                lastMessage: MENSAGEM_EXCLUIDA,
                lastMessageAt: serverTimestamp()
            });
        }

        await batch.commit();

        messageStatus.textContent = "Mensagem excluída.";

    } catch (error) {
        console.error("Erro ao excluir mensagem:", error);

        messageStatus.textContent = erroDePermissao(error)
            ? "Não foi possível excluir. A conversa pode estar indisponível."
            : "Não foi possível excluir a mensagem.";
    }
}

// RENDERIZAR MENSAGEM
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

// CARREGAR MENSAGENS EM TEMPO REAL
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
                empty.textContent =
                    "Esta conversa ainda não tem mensagens.";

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
                mostrarConversaIndisponivel();
                return;
            }

            messageStatus.textContent =
                "Não foi possível carregar as mensagens.";
        }
    );
}

// ENVIAR MENSAGEM
messageForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser || !activeConversationId) return;
    if (conversaIndisponivel) return;

    const text = messageInput.value.trim();

    if (!text) return;

    if (text.length > 2000) {
        messageStatus.textContent =
            "A mensagem ultrapassou o limite permitido.";
        return;
    }

    sendMessageBtn.disabled = true;
    messageStatus.textContent = "";

    try {
        const messagesRef = collection(
            db,
            "conversations",
            activeConversationId,
            "messages"
        );

        const messageRef = doc(messagesRef);

        const conversationRef = doc(
            db,
            "conversations",
            activeConversationId
        );

        const batch = writeBatch(db);

        batch.set(messageRef, {
            text,
            senderId: currentUser.uid,
            createdAt: serverTimestamp()
        });

        batch.update(conversationRef, {
            lastMessage: text,
            lastSenderId: currentUser.uid,
            lastMessageId: messageRef.id,
            lastMessageAt: serverTimestamp()
        });

        await batch.commit();

        messageInput.value = "";
        messageInput.focus();

    } catch (error) {
        console.error("Erro ao enviar mensagem:", error);

        if (erroDePermissao(error)) {
            mostrarConversaIndisponivel();
        } else {
            messageStatus.textContent =
                "Não foi possível enviar a mensagem. Tente novamente.";
        }

    } finally {
        sendMessageBtn.disabled = conversaIndisponivel;
    }
});

// CARREGAR CONVERSAS EM TEMPO REAL
function carregarConversas() {
    const conversationsRef = collection(db, "conversations");

    const conversationsQuery = query(
        conversationsRef,
        where("members", "array-contains", currentUser.uid)
    );

    unsubscribeConversations = onSnapshot(
        conversationsQuery,
        snapshot => {
            conversations = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            conversations.sort((a, b) => {
                const dateA = a.lastMessageAt?.toMillis?.() || 0;
                const dateB = b.lastMessageAt?.toMillis?.() || 0;

                return dateB - dateA;
            });

            renderizarConversas();
        },
        error => {
            console.error("Erro ao carregar conversas:", error);

            conversationList.textContent =
                "Não foi possível carregar as conversas.";
        }
    );
}

// RENDERIZAR LISTA DE CONVERSAS
function renderizarConversas() {
    conversationList.replaceChildren();

    if (!conversations.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";

        empty.textContent =
            "Você ainda não tem conversas. Pesquise um jogador para começar.";

        conversationList.appendChild(empty);
        return;
    }

    conversations.forEach(conversation => {
        const otherUid = conversation.members.find(
            uid => uid !== currentUser.uid
        );

        const player = publicPlayers.find(
            item => item.uid === otherUid
        );

        const name = conversation.memberNames?.[otherUid] ||
            (player ? nomeDoJogador(player) : "Jogador");

        const photo = conversation.memberPhotos?.[otherUid] ||
            (player ? fotoDoJogador(player) : "");

        const button = document.createElement("button");
        button.type = "button";
        button.className = "conversation-item";

        if (conversation.id === activeConversationId) {
            button.classList.add("selected");
        }

        button.appendChild(criarAvatar(photo, name));

        const info = document.createElement("div");
        info.className = "conversation-info";

        const title = document.createElement("strong");
        title.textContent = name;

        const preview = document.createElement("p");

        const prefix = conversation.lastSenderId === currentUser.uid
            ? "Você: "
            : "";

        preview.textContent = prefix + (
            conversation.lastMessage || "Comece uma conversa"
        );

        info.append(title, preview);
        button.appendChild(info);

        button.addEventListener("click", () => {
            abrirConversa(conversation, player);
        });

        conversationList.appendChild(button);
    });
}

// PESQUISA
userSearch.addEventListener("input", pesquisarJogadores);

document.addEventListener("click", event => {
    if (!event.target.closest(".user-search")) {
        searchResults.classList.remove("visible");
    }
});

// VOLTAR PARA A LISTA NO CELULAR
backToConversations.addEventListener("click", () => {
    chatContainer.classList.remove("mobile-chat-open");
});

// AUTENTICAÇÃO
onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = user;

    try {
        await carregarDadosDoUsuario();
        await carregarJogadores();

        carregarConversas();

    } catch (error) {
        console.error("Erro ao inicializar mensagens:", error);

        conversationList.textContent =
            "Erro ao carregar. Verifique sua conexão e as permissões.";
    }
});

// LIMPEZA DOS OUVINTES
window.addEventListener("beforeunload", () => {
    if (unsubscribeConversations) {
        unsubscribeConversations();
    }

    if (unsubscribeMessages) {
        unsubscribeMessages();
    }
});