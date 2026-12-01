
import {
    bloquearUsuario,
    desbloquearUsuario,
    usuarioEstaBloqueado,
    denunciarUsuario
} from "./safety.js";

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
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

/* =========================================
   FIREBASE
========================================= */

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

/* =========================================
   ELEMENTOS E VARIÁVEIS
========================================= */

const $ = seletor => document.querySelector(seletor);

let usuarioLogado = null;
let usuarioAlvo = null;

/* =========================================
   FUNÇÕES AUXILIARES
========================================= */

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

function texto(seletor, valor) {
    const elemento = $(seletor);

    if (elemento) {
        elemento.textContent = valor ?? "";
    }
}

function mostrarMensagem(valor) {
    const mensagem = $("#profileMessage");
    const conteudo = $("#profileContent");

    if (mensagem) {
        mensagem.textContent = valor;
        mensagem.hidden = false;
    }

    if (conteudo) {
        conteudo.hidden = true;
    }
}

function mostrarPerfil() {
    const mensagem = $("#profileMessage");
    const conteudo = $("#profileContent");

    if (mensagem) {
        mensagem.hidden = true;
    }

    if (conteudo) {
        conteudo.hidden = false;
    }
}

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
        partes[0][0] + partes[partes.length - 1][0]
    ).toUpperCase();
}

/* =========================================
   AVATAR E CAPA
========================================= */

function renderizarAvatar(dados) {
    const avatar = $("#publicAvatar");

    if (!avatar) return;

    avatar.replaceChildren();

    const foto = imagemSegura(dados.photoURL);
    const iniciais = obterIniciais(
        dados.name || dados.displayName
    );

    if (foto) {
        const imagem = document.createElement("img");

        imagem.src = foto;
        imagem.alt = "Foto de perfil";
        imagem.loading = "lazy";

        imagem.onerror = () => {
            imagem.onerror = null;
            avatar.replaceChildren();
            avatar.textContent = iniciais;
        };

        avatar.appendChild(imagem);
    } else {
        avatar.textContent = iniciais;
    }
}

function renderizarCapa(dados) {
    const capa = $("#publicCover");

    if (!capa) return;

    const url = imagemSegura(dados.coverURL);

    capa.style.backgroundImage = url
        ? `url("${url}")`
        : "";
}

/* =========================================
   STATUS E PLATAFORMA
========================================= */

function renderizarStatus(dados) {
    const statusPermitidos = [
        "online",
        "away",
        "offline"
    ];

    const status = statusPermitidos.includes(dados.status)
        ? dados.status
        : "offline";

    const nomes = {
        online: "Disponível",
        away: "Ausente",
        offline: "Offline"
    };

    const badge = $("#publicStatus");

    if (badge) {
        badge.textContent = nomes[status];
        badge.className = `status-badge status-${status}`;
    }

    const plataforma = typeof dados.platform === "string"
        ? dados.platform.trim()
        : "";

    const textoPlataforma = plataforma || "Não definida";

    texto("#publicPlatform", textoPlataforma);
    texto("#publicPlatformInfo", textoPlataforma);
    texto("#publicStatusInfo", nomes[status]);
}

/* =========================================
   JOGOS FAVORITOS
========================================= */

function renderizarJogos(jogos) {
    const container = $("#publicGames");

    if (!container) return;

    container.replaceChildren();

    const jogosValidos = jogos.filter(jogo => {
        const nome = typeof jogo === "string"
            ? jogo
            : jogo?.name;

        return typeof nome === "string" && nome.trim();
    });

    if (!jogosValidos.length) {
        container.textContent = "Nenhum jogo adicionado.";
        return;
    }

    jogosValidos.forEach(jogo => {
        const nome = typeof jogo === "string"
            ? jogo
            : jogo.name;

        const imagem = typeof jogo === "object"
            ? imagemSegura(jogo?.imageURL)
            : "";

        const card = criarElemento("article", "game-card");

        if (imagem) {
            const img = document.createElement("img");

            img.src = imagem;
            img.alt = nome;
            img.loading = "lazy";

            img.onerror = () => {
                img.onerror = null;

                img.replaceWith(
                    criarElemento(
                        "div",
                        "game-placeholder",
                        "Sem imagem"
                    )
                );
            };

            card.appendChild(img);
        } else {
            card.appendChild(
                criarElemento(
                    "div",
                    "game-placeholder",
                    "Sem imagem"
                )
            );
        }

        card.appendChild(criarElemento("p", "", nome));
        container.appendChild(card);
    });
}

/* =========================================
   EMBLEMAS
========================================= */

function renderizarEmblemas(emblemas) {
    const container = $("#publicBadges");

    if (!container) return;

    container.replaceChildren();

    if (!emblemas.length) {
        container.textContent = "Nenhum emblema selecionado.";
        return;
    }

    const nomes = {
        first_post: "Primeira publicação",
        explorer: "Explorador",
        team_player: "Espírito de equipe",
        game_master: "Mestre dos jogos",
        creator: "Criador"
    };

    emblemas.forEach(emblema => {
        if (typeof emblema !== "string") return;

        const item = criarElemento(
            "span",
            "",
            nomes[emblema] || emblema
        );

        item.style.padding = "10px 13px";
        item.style.background = "var(--surface-2)";
        item.style.border = "1px solid var(--border)";
        item.style.borderRadius = "10px";
        item.style.fontSize = "13px";

        container.appendChild(item);
    });
}

/* =========================================
   PUBLICAÇÕES
========================================= */

function renderizarPublicacoes(publicacoes, dados) {
    const container = $("#publicPosts");

    if (!container) return;

    container.replaceChildren();

    if (!publicacoes.length) {
        container.appendChild(
            criarElemento(
                "p",
                "empty-message",
                "Nenhuma publicação ainda."
            )
        );

        return;
    }

    [...publicacoes].reverse().forEach(post => {
        if (!post || typeof post !== "object") return;

        const artigo = criarElemento("article", "post-card");
        const autor = criarElemento("div", "post-author");
        const foto = imagemSegura(dados.photoURL);

        if (foto) {
            const avatar = document.createElement("img");

            avatar.className = "post-avatar";
            avatar.src = foto;
            avatar.alt = "";
            avatar.loading = "lazy";

            avatar.onerror = () => {
                avatar.onerror = null;

                avatar.replaceWith(
                    criarElemento(
                        "span",
                        "post-avatar-fallback",
                        obterIniciais(dados.name || dados.displayName)
                    )
                );
            };

            autor.appendChild(avatar);
        } else {
            autor.appendChild(
                criarElemento(
                    "span",
                    "post-avatar-fallback",
                    obterIniciais(dados.name || dados.displayName)
                )
            );
        }

        const nome = criarElemento(
            "strong",
            "",
            post.author || dados.name || dados.displayName || "Jogador"
        );

        autor.appendChild(nome);

        const textoPost = criarElemento(
            "p",
            "post-text",
            post.text || ""
        );

        artigo.append(autor, textoPost);

        const imagemURL = imagemSegura(post.imageURL);

        if (imagemURL) {
            const imagem = document.createElement("img");

            imagem.className = "post-image";
            imagem.src = imagemURL;
            imagem.alt = "Imagem da publicação";
            imagem.loading = "lazy";

            artigo.appendChild(imagem);
        }

        container.appendChild(artigo);
    });
}

/* =========================================
   CARREGAR PERFIL PÚBLICO
========================================= */

async function carregarPerfilPublico(uid) {
    if (!uid) {
        throw new Error("UID do perfil não informado.");
    }

    const referencia = doc(db, "publicUsers", uid);
    const resultado = await getDoc(referencia);

    if (!resultado.exists()) {
        throw new Error(
            "Este jogador ainda não possui um perfil público."
        );
    }

    const dados = resultado.data();

    const nome = dados.name || dados.displayName || "Jogador";

    texto("#publicName", nome);

    texto(
        "#publicBio",
        dados.bio || "Este jogador ainda não adicionou uma biografia."
    );

    texto(
        "#publicAbout",
        dados.about || "Nenhuma informação adicionada."
    );

    const jogos = Array.isArray(dados.favoriteGames)
        ? dados.favoriteGames
        : [];

    const emblemas = Array.isArray(dados.badges)
        ? dados.badges
        : [];

    const publicacoes = Array.isArray(dados.posts)
        ? dados.posts
        : [];

    texto(
        "#publicPostsCount",
        dados.postsCount ?? publicacoes.length
    );

    texto(
        "#publicFriendsCount",
        dados.friendsCount ?? 0
    );

    texto(
        "#publicEventsCount",
        dados.eventsCount ?? 0
    );

    renderizarAvatar(dados);
    renderizarCapa(dados);
    renderizarStatus(dados);
    renderizarJogos(jogos);
    renderizarEmblemas(emblemas);
    renderizarPublicacoes(publicacoes, dados);

    if (
        typeof dados.accentColor === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(dados.accentColor)
    ) {
        document.documentElement.style.setProperty(
            "--accent",
            dados.accentColor
        );
    }

    document.title = `${nome} | Glitch`;

    mostrarPerfil();

    return dados;
}

/* =========================================
   ESTILOS DOS MODAIS
========================================= */

function adicionarEstilosDosModais() {
    if ($("#safetyModalStyles")) return;

    const estilos = document.createElement("style");

    estilos.id = "safetyModalStyles";

    estilos.textContent = `
        .safety-modal {
            position: fixed;
            inset: 0;
            z-index: 2000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }

        .safety-modal[hidden] {
            display: none !important;
        }

        .safety-modal-overlay {
            position: absolute;
            inset: 0;
            background: rgba(5, 6, 10, .78);
            backdrop-filter: blur(7px);
            animation: safetyFadeIn .18s ease;
        }

        .safety-modal-panel {
            position: relative;
            z-index: 1;
            width: min(460px, 100%);
            max-height: calc(100vh - 40px);
            overflow-y: auto;
            padding: 26px;
            border: 1px solid #343640;
            border-radius: 17px;
            background: #1a1b20;
            color: #f2f3f5;
            box-shadow: 0 25px 80px rgba(0,0,0,.5);
            animation: safetyModalIn .2s ease;
        }

        .safety-modal-icon {
            width: 48px;
            height: 48px;
            display: grid;
            place-items: center;
            margin-bottom: 19px;
            border-radius: 14px;
            background: rgba(255,129,43,.12);
            color: #ff812b;
        }

        .safety-modal-icon.danger {
            background: rgba(239,68,68,.12);
            color: #ef6464;
        }

        .safety-modal-icon svg {
            width: 23px;
            height: 23px;
            fill: none;
            stroke: currentColor;
            stroke-width: 1.8;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        .safety-modal-eyebrow {
            margin-bottom: 7px;
            color: #ff812b;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: .13em;
            text-transform: uppercase;
        }

        .safety-modal-title {
            margin: 0;
            color: #f2f3f5;
            font-size: 21px;
            font-weight: 750;
            letter-spacing: -.035em;
        }

        .safety-modal-description {
            margin-top: 10px;
            color: #a3a6af;
            font-size: 12px;
            line-height: 1.7;
        }

        .safety-modal-info {
            margin-top: 18px;
            padding: 13px 14px;
            border: 1px solid rgba(255,129,43,.2);
            border-radius: 10px;
            background: rgba(255,129,43,.06);
            color: #d5b49e;
            font-size: 11px;
            line-height: 1.6;
        }

        .safety-modal-field {
            display: grid;
            gap: 8px;
            margin-top: 19px;
        }

        .safety-modal-field label {
            color: #dedfe3;
            font-size: 12px;
            font-weight: 650;
        }

        .safety-modal-field select,
        .safety-modal-field textarea {
            width: 100%;
            padding: 12px 13px;
            border: 1px solid #383b45;
            border-radius: 9px;
            outline: none;
            background: #15171c;
            color: #f2f3f5;
            font-size: 12px;
            font-family: inherit;
        }

        .safety-modal-field select:focus,
        .safety-modal-field textarea:focus {
            border-color: #ff812b;
            outline: 3px solid rgba(255,129,43,.1);
        }

        .safety-modal-field textarea {
            min-height: 105px;
            resize: vertical;
            line-height: 1.6;
        }

        .safety-modal-field small {
            color: #858994;
            font-size: 10px;
        }

        .safety-modal-counter {
            color: #858994;
            font-size: 10px;
            text-align: right;
        }

        .safety-modal-error {
            min-height: 15px;
            margin-top: 12px;
            color: #ef6464;
            font-size: 11px;
        }

        .safety-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 9px;
            margin-top: 22px;
        }

        .safety-modal-button {
            min-height: 40px;
            padding: 0 16px;
            border: 1px solid #383b45;
            border-radius: 9px;
            background: #25272e;
            color: #e0e1e5;
            font-size: 11px;
            font-weight: 700;
            transition: .18s ease;
        }

        .safety-modal-button:hover {
            border-color: #656975;
            background: #2d3039;
        }

        .safety-modal-button.primary {
            border-color: #ff812b;
            background: #ff812b;
            color: #17181c;
        }

        .safety-modal-button.primary:hover {
            background: #ff984f;
        }

        .safety-modal-button.danger {
            border-color: #dc4545;
            background: #dc4545;
            color: white;
        }

        .safety-modal-button.danger:hover {
            background: #ef5555;
        }

        .safety-modal-button:disabled {
            opacity: .55;
            cursor: wait;
        }

        body.light-theme .safety-modal-panel {
            border-color: #e1e3e8;
            background: #fff;
            color: #24262d;
        }

        body.light-theme .safety-modal-title {
            color: #24262d;
        }

        body.light-theme .safety-modal-description {
            color: #737782;
        }

        body.light-theme .safety-modal-field label {
            color: #34363d;
        }

        body.light-theme .safety-modal-field select,
        body.light-theme .safety-modal-field textarea {
            border-color: #dfe1e6;
            background: #f8f9fb;
            color: #292b32;
        }

        body.light-theme .safety-modal-button:not(.primary):not(.danger) {
            border-color: #dfe1e6;
            background: #f4f5f7;
            color: #454852;
        }

        body.light-theme .safety-modal-info {
            color: #94501f;
        }

        @keyframes safetyFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        @keyframes safetyModalIn {
            from {
                opacity: 0;
                transform: translateY(10px) scale(.985);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }

        @media (max-width: 600px) {
            .safety-modal {
                align-items: flex-end;
                padding: 0;
            }

            .safety-modal-panel {
                width: 100%;
                max-height: 92vh;
                padding: 23px 19px calc(20px + env(safe-area-inset-bottom));
                border-radius: 19px 19px 0 0;
            }

            .safety-modal-actions {
                display: grid;
                grid-template-columns: 1fr 1fr;
            }

            .safety-modal-button {
                min-height: 43px;
            }
        }
    `;

    document.head.appendChild(estilos);
}

/* =========================================
   CRIAR MODAIS
========================================= */

function criarModaisDeSeguranca() {
    if ($("#safetyBlockModal")) return;

    adicionarEstilosDosModais();

    const container = document.createElement("div");

    container.innerHTML = `
        <section
            class="safety-modal"
            id="safetyBlockModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="safetyBlockTitle"
            hidden
        >
            <div class="safety-modal-overlay" data-close-modal></div>

            <div class="safety-modal-panel">
                <div class="safety-modal-icon danger">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="9"></circle>
                        <path d="m5.6 5.6 12.8 12.8"></path>
                    </svg>
                </div>

                <p class="safety-modal-eyebrow">Segurança da conta</p>

                <h2 class="safety-modal-title" id="safetyBlockTitle">
                    Bloquear jogador?
                </h2>

                <p class="safety-modal-description" id="safetyBlockDescription">
                    Deseja realmente bloquear este jogador?
                </p>

                <div class="safety-modal-info" id="safetyBlockInfo">
                    Você poderá desbloquear este jogador posteriormente.
                </div>

                <p class="safety-modal-error" id="safetyBlockError"></p>

                <div class="safety-modal-actions">
                    <button
                        type="button"
                        class="safety-modal-button"
                        data-close-modal
                        id="cancelBlockBtn"
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        class="safety-modal-button danger"
                        id="confirmBlockBtn"
                    >
                        Bloquear jogador
                    </button>
                </div>
            </div>
        </section>

        <section
            class="safety-modal"
            id="safetyReportModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="safetyReportTitle"
            hidden
        >
            <div class="safety-modal-overlay" data-close-modal></div>

            <div class="safety-modal-panel">
                <div class="safety-modal-icon">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 9v4"></path>
                        <path d="M12 17h.01"></path>
                        <path d="M10.3 3.9 2.5 17.4A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z"></path>
                    </svg>
                </div>

                <p class="safety-modal-eyebrow">Central de segurança</p>

                <h2 class="safety-modal-title" id="safetyReportTitle">
                    Denunciar perfil
                </h2>

                <p class="safety-modal-description">
                    Conte para nós o que aconteceu. Sua denúncia será enviada
                    para análise.
                </p>

                <div class="safety-modal-field">
                    <label for="safetyReportReason">
                        Qual é o motivo da denúncia?
                    </label>

                    <select id="safetyReportReason" required>
                        <option value="">Selecione um motivo</option>
                        <option value="spam">Spam ou mensagens indesejadas</option>
                        <option value="harassment">Assédio ou comportamento inadequado</option>
                        <option value="inappropriate_content">Conteúdo impróprio</option>
                        <option value="impersonation">Perfil falso ou falsidade de identidade</option>
                        <option value="other">Outro motivo</option>
                    </select>
                </div>

                <div class="safety-modal-field">
                    <label for="safetyReportDetails">
                        Descrição <span style="color:#858994;font-weight:400">(opcional)</span>
                    </label>

                    <textarea
                        id="safetyReportDetails"
                        maxlength="1000"
                        placeholder="Explique melhor o que aconteceu..."
                    ></textarea>

                    <div class="safety-modal-counter">
                        <span id="safetyReportCounter">0</span>/1000 caracteres
                    </div>
                </div>

                <p class="safety-modal-error" id="safetyReportError"></p>

                <div class="safety-modal-actions">
                    <button
                        type="button"
                        class="safety-modal-button"
                        data-close-modal
                    >
                        Cancelar
                    </button>

                    <button
                        type="button"
                        class="safety-modal-button primary"
                        id="submitReportBtn"
                    >
                        Enviar denúncia
                    </button>
                </div>
            </div>
        </section>
    `;

    while (container.firstElementChild) {
        document.body.appendChild(container.firstElementChild);
    }

    document.querySelectorAll("[data-close-modal]").forEach(botao => {
        botao.addEventListener("click", fecharModalSeguranca);
    });

    $("#safetyReportDetails").addEventListener("input", evento => {
        $("#safetyReportCounter").textContent =
            evento.target.value.length;
    });

    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape") {
            fecharModalSeguranca();
        }
    });
}

/* =========================================
   CONTROLE DOS MODAIS
========================================= */

let modalAnterior = null;

function abrirModalSeguranca(id) {
    fecharModalSeguranca();

    const modal = $("#" + id);

    if (!modal) return;

    modalAnterior = document.activeElement;

    modal.hidden = false;
    document.body.classList.add("modal-open");

    const primeiroBotao = modal.querySelector("button, select");

    if (primeiroBotao) {
        setTimeout(() => primeiroBotao.focus(), 50);
    }
}

function fecharModalSeguranca() {
    const modais = [
        $("#safetyBlockModal"),
        $("#safetyReportModal")
    ];

    let fechou = false;

    modais.forEach(modal => {
        if (modal && !modal.hidden) {
            modal.hidden = true;
            fechou = true;
        }
    });

    if (fechou) {
        document.body.classList.remove("modal-open");

        if (modalAnterior && typeof modalAnterior.focus === "function") {
            modalAnterior.focus();
        }

        modalAnterior = null;
    }
}

/* =========================================
   SEGURANÇA
========================================= */

async function configurarAcoesDeSeguranca(user, targetUid) {
    const container = $("#profileSafetyActions");
    const blockButton = $("#blockPlayerBtn");
    const reportButton = $("#reportPlayerBtn");
    const message = $("#safetyActionMessage");

    if (!container || !blockButton || !reportButton || !message) {
        return;
    }

    if (user.uid === targetUid) {
        container.hidden = true;
        return;
    }

    container.hidden = false;

    criarModaisDeSeguranca();

    const blockModal = $("#safetyBlockModal");
    const reportModal = $("#safetyReportModal");

    const blockTitle = $("#safetyBlockTitle");
    const blockDescription = $("#safetyBlockDescription");
    const blockInfo = $("#safetyBlockInfo");
    const blockError = $("#safetyBlockError");
    const confirmBlockButton = $("#confirmBlockBtn");

    const reportReason = $("#safetyReportReason");
    const reportDetails = $("#safetyReportDetails");
    const reportError = $("#safetyReportError");
    const submitReportButton = $("#submitReportBtn");

    let bloqueado = await usuarioEstaBloqueado(targetUid);

    function atualizarBotaoBloqueio() {
        blockButton.textContent = bloqueado
            ? "Desbloquear jogador"
            : "Bloquear jogador";
    }

    function prepararModalBloqueio() {
        blockError.textContent = "";

        if (bloqueado) {
            blockTitle.textContent = "Desbloquear jogador?";
            blockDescription.textContent =
                "Deseja permitir novamente as interações com este jogador?";

            blockInfo.textContent =
                "Ao desbloquear, o jogador deixará de constar na sua lista de bloqueados.";

            confirmBlockButton.textContent = "Desbloquear";
            confirmBlockButton.className =
                "safety-modal-button primary";
        } else {
            blockTitle.textContent = "Bloquear jogador?";
            blockDescription.textContent =
                "Tem certeza de que deseja bloquear este jogador?";

            blockInfo.textContent =
                "Você poderá desbloquear este jogador posteriormente nas opções de segurança.";

            confirmBlockButton.textContent = "Bloquear jogador";
            confirmBlockButton.className =
                "safety-modal-button danger";
        }

        abrirModalSeguranca("safetyBlockModal");
    }

    atualizarBotaoBloqueio();

    blockButton.addEventListener("click", () => {
        if (blockButton.disabled) return;

        prepararModalBloqueio();
    });

    confirmBlockButton.addEventListener("click", async () => {
        if (confirmBlockButton.disabled) return;

        confirmBlockButton.disabled = true;
        blockError.textContent = "";

        const estavaBloqueado = bloqueado;

        confirmBlockButton.textContent = estavaBloqueado
            ? "Desbloqueando..."
            : "Bloqueando...";

        try {
            if (estavaBloqueado) {
                await desbloquearUsuario(targetUid);
                bloqueado = false;

                message.textContent = "Jogador desbloqueado.";
                message.className = "message success";
            } else {
                await bloquearUsuario(targetUid);
                bloqueado = true;

                message.textContent = "Jogador bloqueado.";
                message.className = "message success";
            }

            atualizarBotaoBloqueio();
            fecharModalSeguranca();

        } catch (error) {
            console.error("Erro ao bloquear/desbloquear:", error);

            blockError.textContent =
                "Não foi possível realizar essa ação. Tente novamente.";

            confirmBlockButton.textContent = estavaBloqueado
                ? "Desbloquear"
                : "Bloquear jogador";

        } finally {
            confirmBlockButton.disabled = false;
        }
    });

    reportButton.addEventListener("click", () => {
        if (reportButton.disabled) return;

        reportReason.value = "";
        reportDetails.value = "";
        $("#safetyReportCounter").textContent = "0";
        reportError.textContent = "";

        abrirModalSeguranca("safetyReportModal");
    });

    submitReportButton.addEventListener("click", async () => {
        if (submitReportButton.disabled) return;

        const reason = reportReason.value;
        const details = reportDetails.value.trim();

        const motivosPermitidos = [
            "spam",
            "harassment",
            "inappropriate_content",
            "impersonation",
            "other"
        ];

        if (!motivosPermitidos.includes(reason)) {
            reportError.textContent =
                "Selecione um motivo para continuar.";
            reportReason.focus();
            return;
        }

        if (details.length > 1000) {
            reportError.textContent =
                "A descrição deve ter no máximo 1000 caracteres.";
            reportDetails.focus();
            return;
        }

        submitReportButton.disabled = true;
        submitReportButton.textContent = "Enviando...";
        reportError.textContent = "";

        try {
            await denunciarUsuario(
                targetUid,
                reason,
                details
            );

            message.textContent = "Denúncia enviada com sucesso.";
            message.className = "message success";

            fecharModalSeguranca();

        } catch (error) {
            console.error("Erro ao denunciar:", error);

            reportError.textContent =
                "Não foi possível enviar a denúncia. Tente novamente.";

        } finally {
            submitReportButton.disabled = false;
            submitReportButton.textContent = "Enviar denúncia";
        }
    });
}

/* =========================================
   TEMA
========================================= */

function aplicarTema() {
    let tema = "escuro";

    try {
        tema = localStorage.getItem("tema") || "escuro";
    } catch (erro) {
        console.warn("Não foi possível ler o tema salvo:", erro);
    }

    const temaClaro = tema === "claro" || tema === "light";

    document.body.classList.toggle("light-theme", temaClaro);
    document.body.classList.toggle("light-mode", temaClaro);
}

/* =========================================
   INICIALIZAÇÃO
========================================= */

aplicarTema();

// Esconde as ações de amizade, pois esse sistema não será utilizado.
const acoesAmizade = $("#profileRelationshipActions");

if (acoesAmizade) {
    acoesAmizade.hidden = true;
}

onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    usuarioLogado = user;

    const parametros = new URLSearchParams(
        window.location.search
    );

    const uid = parametros.get("uid");

    if (!uid || uid === "undefined" || uid === "null") {
        mostrarMensagem("Não foi possível identificar este jogador.");
        return;
    }

    usuarioAlvo = uid;

    try {
        await carregarPerfilPublico(uid);

    } catch (erro) {
        console.error("Erro ao carregar perfil público:", erro);

        if (erro.code === "permission-denied") {
            mostrarMensagem(
                "O Firebase não permitiu acessar este perfil. Verifique as regras de leitura de publicUsers."
            );
        } else if (erro.code === "unavailable") {
            mostrarMensagem(
                "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente."
            );
        } else {
            mostrarMensagem(
                erro.message || "Não foi possível carregar este perfil."
            );
        }

        return;
    }

    if (user.uid !== uid) {
        try {
            await configurarAcoesDeSeguranca(user, uid);

        } catch (erro) {
            console.error("Erro ao configurar segurança:", erro);

            texto(
                "#safetyActionMessage",
                "As opções de segurança não puderam ser carregadas."
            );
        }
    } else {
        const seguranca = $("#profileSafetyActions");

        if (seguranca) {
            seguranca.hidden = true;
        }
    }
});
