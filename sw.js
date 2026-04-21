self.addEventListener('install', (event) => {
    console.log('Service Worker 安装中...');
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    console.log('Service Worker 激活中...');
    event.waitUntil(clients.claim());
});

self.addEventListener('notificationclick', (event) => {
    console.log('通知被点击:', event.notification.tag);
    
    event.notification.close();
    
    const todoId = event.notification.tag ? event.notification.tag.replace('memo-', '') : null;
    
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                for (const client of clientList) {
                    if (client.url && 'focus' in client) {
                        client.focus();
                        if (todoId) {
                            client.postMessage({
                                type: 'HIGHLIGHT_TODO',
                                todoId: todoId
                            });
                        }
                        return client;
                    }
                }
                if (clients.openWindow) {
                    return clients.openWindow('/');
                }
            })
    );
});

self.addEventListener('notificationclose', (event) => {
    console.log('通知被关闭:', event.notification.tag);
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'CHECK_REMINDERS') {
        console.log('收到检查提醒的消息');
    }
});
