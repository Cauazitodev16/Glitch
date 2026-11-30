import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    deleteDoc,
    addDoc,
    collection,
    serverTimestamp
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

function validarUsuarioAlvo(targetUid) {
    const user = auth.currentUser;

    if (!user) {
        throw new Error("Você precisa estar logado.");
    }

    if (!targetUid || targetUid === user.uid) {
        throw new Error("Usuário inválido.");
    }

    return user;
}

// VERIFICAR SE O USUÁRIO LOGADO BLOQUEOU O ALVO
export async function usuarioEstaBloqueado(targetUid) {
    const user = validarUsuarioAlvo(targetUid);

    const referencia = doc(
        db,
        "users",
        user.uid,
        "blocked",
        targetUid
    );

    const resultado = await getDoc(referencia);

    return resultado.exists();
}

// BLOQUEAR JOGADOR
export async function bloquearUsuario(targetUid) {
    const user = validarUsuarioAlvo(targetUid);

    await setDoc(
        doc(db, "users", user.uid, "blocked", targetUid),
        {
            uid: targetUid,
            createdAt: serverTimestamp()
        }
    );
}

// DESBLOQUEAR JOGADOR
export async function desbloquearUsuario(targetUid) {
    const user = validarUsuarioAlvo(targetUid);

    await deleteDoc(
        doc(db, "users", user.uid, "blocked", targetUid)
    );
}

// DENUNCIAR JOGADOR
export async function denunciarUsuario(
    targetUid,
    reason,
    details = ""
) {
    const user = validarUsuarioAlvo(targetUid);

    const motivosPermitidos = [
        "spam",
        "harassment",
        "inappropriate_content",
        "impersonation",
        "other"
    ];

    if (!motivosPermitidos.includes(reason)) {
        throw new Error("Motivo de denúncia inválido.");
    }

    if (typeof details !== "string" || details.length > 1000) {
        throw new Error("A descrição ultrapassou o limite permitido.");
    }

    await addDoc(collection(db, "reports"), {
        reporterUid: user.uid,
        targetUid,
        reason,
        details: details.trim(),
        status: "new",
        createdAt: serverTimestamp()
    });
}