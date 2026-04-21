const CACHE_NAME = 'memo-notification-v1';

self.addEventListener('install', (event) => {
    console.log('[SW] Service Worker 安装中...');
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    console.log('[SW] Service Worker 激活中...');
    
    event.waitUntil(
        Promise.all([
            clients.claim(),
            caches.keys().then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => {
                        if (cacheName !== CACHE_NAME) {
                            console.log('[SW] 删除旧缓存:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
        ])
    );
});

self.addEventListener('notificationclick', (event) => {
    console.log('[SW] 通知被点击:', event.notification.tag);
    console.log('[SW] 通知数据:', event.notification.data);
    
    event.notification.close();
    
    const todoId = event.notification.data ? event.notification.data.todoId : null;
    const url = event.notification.data ? event.notification.data.url : '/';
    
    console.log('[SW] 待办事项ID:', todoId);
    console.log('[SW] 目标URL:', url);
    
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                console.log('[SW] 找到的客户端数量:', clientList.length);
                
                for (const client of clientList) {
                    console.log('[SW] 客户端URL:', client.url);
                    console.log('[SW] 客户端已聚焦:', client.focused);
                    
                    if (client.url && 'focus' in client) {
                        console.log('[SW] 尝试聚焦客户端...');
                        
                        if (todoId) {
                            console.log('[SW] 发送消息到客户端:', { type: 'NOTIFICATION_CLICK', todoId: todoId });
                            client.postMessage({
                                type: 'NOTIFICATION_CLICK',
                                todoId: todoId
                            });
                        }
                        
                        return client.focus().then((focusedClient) => {
                            console.log('[SW] 客户端已聚焦:', focusedClient ? '成功' : '失败');
                            return focusedClient;
                        });
                    }
                }
                
                if (clients.openWindow) {
                    console.log('[SW] 没有找到活跃客户端，打开新窗口...');
                    return clients.openWindow(url || '/');
                }
            })
            .catch((error) => {
                console.error('[SW] 处理通知点击时出错:', error);
            })
    );
});

self.addEventListener('notificationclose', (event) => {
    console.log('[SW] 通知被关闭:', event.notification.tag);
    console.log('[SW] 关闭原因:', event);
});

self.addEventListener('push', (event) => {
    console.log('[SW] 收到推送消息:', event);
    
    if (event.data) {
        const data = event.data.json();
        console.log('[SW] 推送数据:', data);
        
        const options = {
            body: data.body || '您有待办事项需要处理',
            icon: data.icon || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📝</text></svg>',
            badge: data.badge || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📝</text></svg>',
            tag: data.tag || 'memo-notification',
            requireInteraction: data.requireInteraction || false,
            renotify: data.renotify || false,
            data: data.data || {}
        };
        
        event.waitUntil(
            self.registration.showNotification(data.title || '备忘录提醒', options)
                .then(() => {
                    console.log('[SW] 推送通知显示成功');
                })
                .catch((error) => {
                    console.error('[SW] 推送通知显示失败:', error);
                })
        );
    }
});

self.addEventListener('message', (event) => {
    console.log('[SW] 收到来自客户端的消息:', event.data);
    
    if (event.data && event.data.type) {
        switch (event.data.type) {
            case 'CHECK_NOTIFICATIONS':
                console.log('[SW] 检查通知...');
                self.registration.getNotifications().then((notifications) => {
                    console.log('[SW] 当前活动通知数量:', notifications.length);
                    notifications.forEach((n, index) => {
                        console.log(`[SW] 通知 ${index + 1}:`, n.tag, n.title);
                    });
                });
                break;
                
            case 'CLOSE_NOTIFICATION':
                if (event.data.tag) {
                    console.log('[SW] 尝试关闭通知:', event.data.tag);
                    self.registration.getNotifications({ tag: event.data.tag })
                        .then((notifications) => {
                            notifications.forEach((n) => {
                                console.log('[SW] 关闭通知:', n.tag);
                                n.close();
                            });
                        });
                }
                break;
                
            case 'PING':
                console.log('[SW] 收到 PING，回复 PONG');
                event.source.postMessage({ type: 'PONG', timestamp: Date.now() });
                break;
        }
    }
});

self.addEventListener('sync', (event) => {
    console.log('[SW] 后台同步事件:', event.tag);
    
    if (event.tag === 'sync-notifications') {
        console.log('[SW] 执行通知同步...');
    }
});

console.log('[SW] Service Worker 脚本已加载');
