
import {
    collection,
    addDoc,
    query,
    orderBy,
    limit,
    onSnapshot,
    doc,
    updateDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

export function inicializarNotificacoes({ db, auth }) {
    const notificationList = document.getElementById("notificationList");
    const notificationCount = document.getElementById("notificationCount");
    const notificationButton = document.getElementById("notificationButton");

    if (!notificationList || !notificationCount || !auth?.currentUser) {
    console.warn("Elementos de notificação ou usuário não encontrados.");
    return;
}

    const uid = auth.currentUser.uid;

    const notificationsRef = collection(
        db,
        "notifications",
        uid,
        "items"
    );

    const notificationsQuery = query(
        notificationsRef,
        orderBy("createdAt", "desc"),
        limit(30)
    );

    let unsubscribe = null;

    unsubscribe = onSnapshot(
        notificationsQuery,
        snapshot => {
            notificationList.replaceChildren();

            let unread = 0;

            snapshot.forEach(notificationDoc => {
                const notification = notificationDoc.data();

                if (!notification.read) unread++;

                const item = document.createElement("button");
                item.type = "button";
                item.className = "notification-item";

                if (!notification.read) {
                    item.classList.add("unread");
                }

                const title = document.createElement("strong");
                title.textContent = notification.title || "Notificação";

                const body = document.createElement("p");
                body.textContent = notification.body || "";

                const date = document.createElement("small");
                date.textContent = notification.createdAt?.toDate
                    ? notification.createdAt.toDate().toLocaleString("pt-BR")
                    : "Agora";

                item.append(title, body, date);

                item.addEventListener("click", async () => {
                    try {
                        await updateDoc(
                            doc(notificationsRef, notificationDoc.id),
                            { read: true }
                        );

                        if (notification.conversationId) {
                            window.location.href =
                                `mensagens.html?conversation=${encodeURIComponent(notification.conversationId)}`;
                        }
                    } catch (error) {
                        console.error("Erro ao abrir notificação:", error);
                    }
                });

                notificationList.appendChild(item);
            });

            notificationCount.textContent = unread > 99
                ? "99+"
                : String(unread);

            notificationCount.hidden = unread === 0;

            if (!snapshot.size) {
                const empty = document.createElement("p");
                empty.textContent = "Você não tem notificações.";
                empty.className = "empty-state";
                notificationList.appendChild(empty);
            }
        },
        error => {
            console.error("Erro ao carregar notificações:", error);
        }
    );

    notificationButton?.addEventListener("click", () => {
        notificationList.classList.toggle("visible");
    });

    return () => unsubscribe?.();
}

export async function criarNotificacao({
    db,
    recipientId,
    type,
    title,
    body,
    senderId = null,
    conversationId = null
}) {
    if (!recipientId || !type || !title || !body) {
        throw new Error("Dados incompletos para criar notificação.");
    }

    return addDoc(
        collection(db, "notifications", recipientId, "items"),
        {
            type,
            title,
            body,
            senderId,
            conversationId,
            read: false,
            createdAt: serverTimestamp()
        }
    );
}
