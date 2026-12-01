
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

// Configuração Firebase.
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
let logoutEmAndamento = false;

// Estilos do modal.
function adicionarEstilosModal() {
    if (document.getElementById("logoutModalStyles")) return;

    const style = document.createElement("style");
    style.id = "logoutModalStyles";

    style.textContent = `
        .glitch-logout-overlay {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(5, 6, 10, 0.72);
            backdrop-filter: blur(7px);
            -webkit-backdrop-filter: blur(7px);
            opacity: 0;
            visibility: hidden;
            transition: opacity .2s ease, visibility .2s ease;
        }

        .glitch-logout-overlay.active {
            opacity: 1;
            visibility: visible;
        }

        .glitch-logout-modal {
            width: 100%;
            max-width: 420px;
            padding: 30px;
            border: 1px solid #343640;
            border-radius: 18px;
            background: #1a1b20;
            color: #f2f3f5;
            box-shadow: 0 24px 80px rgba(0,0,0,.4);
            transform: translateY(12px) scale(.98);
            transition: transform .2s ease;
        }

        .glitch-logout-overlay.active .glitch-logout-modal {
            transform: translateY(0) scale(1);
        }

        .glitch-logout-icon {
            width: 48px;
            height: 48px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 20px;
            border-radius: 14px;
            background: rgba(239,68,68,.12);
            color: #ef4444;
        }

        .glitch-logout-icon svg {
            width: 24px;
            height: 24px;
            fill: none;
            stroke: currentColor;
            stroke-width: 1.8;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        .glitch-logout-modal h2 {
            margin: 0 0 10px;
            font-size: 21px;
            font-weight: 700;
        }

        .glitch-logout-modal p {
            margin: 0;
            color: #a3a6af;
            font-size: 14px;
            line-height: 1.6;
        }

        .glitch-logout-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 28px;
        }

        .glitch-logout-actions button {
            min-height: 42px;
            padding: 0 18px;
            border: 0;
            border-radius: 9px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            transition: .2s ease;
        }

        .glitch-logout-cancel {
            background: #292b33;
            color: #e5e7eb;
        }

        .glitch-logout-cancel:hover {
            background: #363943;
        }

        .glitch-logout-confirm {
            background: #ef4444;
            color: #fff;
        }

        .glitch-logout-confirm:hover {
            background: #dc2626;
        }

        .glitch-logout-actions button:disabled {
            opacity: .55;
            cursor: not-allowed;
        }

        body.light-theme .glitch-logout-modal {
            background: #fff;
            color: #202127;
            border-color: #e5e7eb;
            box-shadow: 0 24px 80px rgba(0,0,0,.18);
        }

        body.light-theme .glitch-logout-modal p {
            color: #707581;
        }

        body.light-theme .glitch-logout-cancel {
            background: #f0f1f4;
            color: #343640;
        }

        body.light-theme .glitch-logout-cancel:hover {
            background: #e5e7eb;
        }

        @media (max-width: 480px) {
            .glitch-logout-modal {
                padding: 24px;
            }

            .glitch-logout-actions {
                flex-direction: column-reverse;
            }

            .glitch-logout-actions button {
                width: 100%;
            }
        }
    `;

    document.head.appendChild(style);
}

// Cria o modal.
function criarModalLogout() {
    if (document.getElementById("logoutModal")) return;

    adicionarEstilosModal();

    const overlay = document.createElement("div");
    overlay.id = "logoutModal";
    overlay.className = "glitch-logout-overlay";

    overlay.innerHTML = `
        <div
            class="glitch-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logoutModalTitle"
            aria-describedby="logoutModalDescription"
            tabindex="-1"
        >
            <div class="glitch-logout-icon">
                <svg viewBox="0 0 24 24">
                    <path d="M10 17l5-5-5-5"/>
                    <path d="M15 12H3"/>
                    <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>
                </svg>
            </div>

            <h2 id="logoutModalTitle">Sair da sua conta?</h2>

            <p id="logoutModalDescription">
                Sua sessão será encerrada neste dispositivo.
                Você precisará entrar novamente para acessar o Glitch.
            </p>

            <div class="glitch-logout-actions">
                <button
                    type="button"
                    class="glitch-logout-cancel"
                    id="cancelLogout"
                >
                    Cancelar
                </button>

                <button
                    type="button"
                    class="glitch-logout-confirm"
                    id="confirmLogout"
                >
                    Sair da conta
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    const cancelButton = document.getElementById("cancelLogout");
    const confirmButton = document.getElementById("confirmLogout");

    cancelButton.addEventListener("click", fecharModalLogout);

    confirmButton.addEventListener("click", realizarLogout);

    overlay.addEventListener("click", event => {
        if (event.target === overlay && !logoutEmAndamento) {
            fecharModalLogout();
        }
    });
}

// Abre o modal.
function abrirModalLogout() {
    criarModalLogout();

    const modal = document.getElementById("logoutModal");
    const painel = modal.querySelector(".glitch-logout-modal");

    modal.classList.add("active");

    document.body.style.overflow = "hidden";

    painel.focus();
}

// Fecha o modal.
function fecharModalLogout() {
    if (logoutEmAndamento) return;

    const modal = document.getElementById("logoutModal");

    if (!modal) return;

    modal.classList.remove("active");

    document.body.style.overflow = "";

    logoutButton.focus();
}

// Executa o logout.
async function realizarLogout() {
    if (logoutEmAndamento) return;

    logoutEmAndamento = true;

    const confirmButton = document.getElementById("confirmLogout");
    const cancelButton = document.getElementById("cancelLogout");

    confirmButton.disabled = true;
    cancelButton.disabled = true;

    confirmButton.textContent = "Saindo...";

    try {
        await signOut(auth);

        window.location.replace("index.html");

    } catch (error) {
        console.error("Erro ao sair:", error);

        logoutEmAndamento = false;

        confirmButton.disabled = false;
        cancelButton.disabled = false;

        confirmButton.textContent = "Sair da conta";

        saveStatus.textContent =
            "Não foi possível sair da conta. Tente novamente.";
    }
}

// ESC fecha o modal.
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !logoutEmAndamento) {
        fecharModalLogout();
    }
});

// Aplica o tema escolhido.
function aplicarTema(tema) {
    const temaClaro = tema === "light";

    document.body.classList.toggle(
        "light-mode",
        temaClaro
    );

    document.body.classList.toggle(
        "light-theme",
        temaClaro
    );

    localStorage.setItem(
        "tema",
        temaClaro ? "claro" : "escuro"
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
            dados.username ||
            dados.displayName ||
            user.displayName ||
            "Não informado";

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

// Abre o modal ao clicar em sair.
logoutButton.addEventListener("click", abrirModalLogout);

// Verifica autenticação.
onAuthStateChanged(auth, async user => {
    if (!user) {
        window.location.replace("index.html");
        return;
    }

    await carregarConfiguracoes(user);
});
