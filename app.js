class TodoApp {
    constructor() {
        this.todos = this.loadTodos();
        this.reminderInterval = null;
        this.activeNotifications = new Map();
        this.serviceWorkerRegistration = null;
        this.notificationPermission = 'unknown';
        this.isFileProtocol = window.location.protocol === 'file:';
        this.init();
    }

    async init() {
        console.log('========================================');
        console.log('📝 备忘录应用初始化中...');
        console.log('========================================');
        
        this.checkProtocolCompatibility();
        this.checkNotificationSupport();
        this.bindEvents();
        this.render();
        this.startReminderCheck();
        this.setDefaultDate();
        this.setupToggleReminderSettings();
        
        if (!this.isFileProtocol) {
            await this.setupServiceWorker();
        }
        
        await this.checkAndRequestNotificationPermission();
        this.logNotificationStatus();
    }

    checkProtocolCompatibility() {
        console.log('检查协议兼容性:');
        console.log('  - 当前协议:', window.location.protocol);
        console.log('  - 是否 file 协议:', this.isFileProtocol);
        
        if (this.isFileProtocol) {
            console.warn('⚠️ ⚠️ ⚠️ 重要提示 ⚠️ ⚠️ ⚠️');
            console.warn('当前使用 file:// 协议，这会导致以下问题:');
            console.warn('  1. Service Worker 无法正常工作');
            console.warn('  2. Windows 通知中心可能无法收到通知');
            console.warn('  3. 某些浏览器功能可能受限');
            console.warn('');
            console.warn('💡 建议解决方案:');
            console.warn('  1. 使用本地服务器运行 (如: npx serve .)');
            console.warn('  2. 或者使用 VS Code 的 "Live Server" 扩展');
            console.warn('  3. 普通 Notification API 可能仍可工作，但通知可能不会出现在通知中心');
            console.warn('========================================');
            
            setTimeout(() => {
                this.showToast('⚠️ 协议限制', 'file://协议下通知功能受限，请使用本地服务器运行');
            }, 1000);
        }
    }

    checkNotificationSupport() {
        console.log('检查通知支持情况:');
        console.log('  - Notification API:', 'Notification' in window ? '✓ 支持' : '✗ 不支持');
        console.log('  - Service Worker:', 'serviceWorker' in navigator ? '✓ 支持' : '✗ 不支持');
        console.log('  - showNotification:', 'serviceWorker' in navigator && 'showNotification' in ServiceWorkerRegistration.prototype ? '✓ 支持' : '✗ 不支持');
        
        if ('Notification' in window) {
            console.log('  - 当前权限状态:', Notification.permission);
            this.notificationPermission = Notification.permission;
        }
        
        console.log('  - 浏览器:', navigator.userAgent);
    }

    logNotificationStatus() {
        console.log('========================================');
        console.log('📊 通知系统状态报告:');
        console.log('========================================');
        console.log('  1. 协议类型:', window.location.protocol, this.isFileProtocol ? '(⚠️ 受限)' : '(✓ 正常)');
        console.log('  2. Notification API:', 'Notification' in window ? '✓ 支持' : '✗ 不支持');
        console.log('  3. Service Worker:', this.serviceWorkerRegistration ? '✓ 已注册' : '✗ 未注册');
        console.log('  4. 权限状态:', this.notificationPermission);
        console.log('  5. SW showNotification:', this.serviceWorkerRegistration && 'showNotification' in this.serviceWorkerRegistration ? '✓ 可用' : '✗ 不可用');
        console.log('========================================');
        
        if (this.isFileProtocol || Notification.permission === 'denied') {
            console.log('💡 问题诊断:');
            if (this.isFileProtocol) {
                console.log('  ⚠️ file://协议限制 - 请使用本地服务器运行');
            }
            if (Notification.permission === 'denied') {
                console.log('  ⚠️ 通知权限被拒绝 - 请在浏览器设置中允许通知');
            }
        }
    }

    async setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                console.log('正在注册 Service Worker...');
                
                const registration = await navigator.serviceWorker.register('sw.js', {
                    scope: './'
                });
                
                this.serviceWorkerRegistration = registration;
                console.log('✓ Service Worker 注册成功:', registration.scope);
                
                registration.addEventListener('updatefound', () => {
                    console.log('发现 Service Worker 更新');
                });

                if (registration.installing) {
                    console.log('Service Worker 正在安装');
                }
                if (registration.waiting) {
                    console.log('Service Worker 等待激活');
                }
                if (registration.active) {
                    console.log('Service Worker 已激活');
                }

                this.setupSWMessageListener();
                
            } catch (error) {
                console.log('✗ Service Worker 注册失败:', error);
                console.log('将使用普通 Notification API 作为后备方案');
            }
        } else {
            console.log('浏览器不支持 Service Worker');
        }
    }

    setupSWMessageListener() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                console.log('收到来自 Service Worker 的消息:', event.data);
                
                if (event.data && event.data.type === 'NOTIFICATION_CLICK') {
                    const todoId = event.data.todoId;
                    if (todoId) {
                        window.focus();
                        this.highlightTodo(todoId);
                    }
                }
            });
        }
    }

    async checkAndRequestNotificationPermission() {
        if (!('Notification' in window)) {
            console.log('浏览器不支持 Notification API');
            this.notificationPermission = 'unsupported';
            return false;
        }

        console.log('检查通知权限...');
        
        if (Notification.permission === 'granted') {
            console.log('✓ 通知权限已授权');
            this.notificationPermission = 'granted';
            return true;
        }

        if (Notification.permission === 'denied') {
            console.log('✗ 通知权限已被拒绝');
            console.log('  请在浏览器设置中手动允许通知');
            this.notificationPermission = 'denied';
            return false;
        }

        console.log('请求通知权限...');
        
        try {
            const permission = await Notification.requestPermission();
            this.notificationPermission = permission;
            
            if (permission === 'granted') {
                console.log('✓ 通知权限授权成功');
                return true;
            } else {
                console.log('✗ 通知权限被拒绝:', permission);
                return false;
            }
        } catch (error) {
            console.log('✗ 请求通知权限时出错:', error);
            return false;
        }
    }

    setDefaultDate() {
        const today = new Date().toISOString().split('T')[0];
        const dateInput = document.getElementById('todo-due-date');
        if (dateInput) {
            dateInput.value = today;
            dateInput.min = today;
        }
    }

    setupToggleReminderSettings() {
        const reminderCheckbox = document.getElementById('todo-reminder');
        const reminderAdvanced = document.getElementById('reminder-advanced');
        const editReminderCheckbox = document.getElementById('edit-todo-reminder');
        const editReminderAdvanced = document.getElementById('edit-reminder-advanced');

        const toggleVisibility = (checkbox, advanced) => {
            if (checkbox && advanced) {
                advanced.style.display = checkbox.checked ? 'block' : 'none';
            }
        };

        if (reminderCheckbox && reminderAdvanced) {
            toggleVisibility(reminderCheckbox, reminderAdvanced);
            reminderCheckbox.addEventListener('change', () => {
                toggleVisibility(reminderCheckbox, reminderAdvanced);
            });
        }

        if (editReminderCheckbox && editReminderAdvanced) {
            editReminderCheckbox.addEventListener('change', () => {
                toggleVisibility(editReminderCheckbox, editReminderAdvanced);
            });
        }
    }

    loadTodos() {
        try {
            const stored = localStorage.getItem('memo-todos');
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.log('加载待办事项时出错:', error);
            return [];
        }
    }

    saveTodos() {
        try {
            localStorage.setItem('memo-todos', JSON.stringify(this.todos));
        } catch (error) {
            console.log('保存待办事项时出错:', error);
        }
    }

    bindEvents() {
        const todoForm = document.getElementById('todo-form');
        const editForm = document.getElementById('edit-form');
        const modal = document.getElementById('edit-modal');
        const closeBtn = document.querySelector('.close-btn');
        const filterStatus = document.getElementById('filter-status');
        const filterPriority = document.getElementById('filter-priority');
        const toastClose = document.querySelector('.toast-close');
        const notificationToast = document.getElementById('notification-toast');

        if (todoForm) {
            todoForm.addEventListener('submit', (e) => this.handleAddTodo(e));
        }
        
        if (editForm) {
            editForm.addEventListener('submit', (e) => this.handleEditTodo(e));
        }
        
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeEditModal());
        }
        
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeEditModal();
            });
        }

        if (filterStatus) {
            filterStatus.addEventListener('change', () => this.render());
        }
        
        if (filterPriority) {
            filterPriority.addEventListener('change', () => this.render());
        }

        if (toastClose && notificationToast) {
            toastClose.addEventListener('click', () => {
                notificationToast.classList.remove('show');
            });
        }

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                console.log('页面变为可见，检查提醒...');
                this.checkReminders();
            }
        });
    }

    handleAddTodo(e) {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const todo = this.createTodoFromFormData(formData);
        
        this.todos.push(todo);
        this.saveTodos();
        this.render();
        
        e.target.reset();
        this.setDefaultDate();
        
        const reminderCheckbox = document.getElementById('todo-reminder');
        const recurringCheckbox = document.getElementById('todo-recurring-reminder');
        const persistentCheckbox = document.getElementById('todo-persistent-notification');
        
        if (reminderCheckbox) reminderCheckbox.checked = true;
        if (recurringCheckbox) recurringCheckbox.checked = true;
        if (persistentCheckbox) persistentCheckbox.checked = true;
        
        this.setupToggleReminderSettings();
        
        this.showToast('成功', '待办事项已添加');
        console.log('添加了新的待办事项:', todo.title);
    }

    handleEditTodo(e) {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const todoId = document.getElementById('edit-todo-id').value;
        const index = this.todos.findIndex(t => t.id === todoId);
        
        if (index !== -1) {
            const updatedTodo = this.createTodoFromFormData(formData);
            this.todos[index] = {
                ...this.todos[index],
                ...updatedTodo,
                id: todoId,
                completed: this.todos[index].completed,
                createdAt: this.todos[index].createdAt,
                reminderShown: false,
                lastReminderTime: null
            };
            this.saveTodos();
            this.render();
            this.closeEditModal();
            this.showToast('成功', '待办事项已更新');
            console.log('更新了待办事项:', updatedTodo.title);
        }
    }

    createTodoFromFormData(formData) {
        const dueDate = formData.get('dueDate');
        const dueTime = formData.get('dueTime') || '23:59';
        const dueDateTime = new Date(`${dueDate}T${dueTime}`);
        const reminderOffset = parseInt(formData.get('reminderOffset') || '60', 10);
        
        return {
            id: this.generateId(),
            title: formData.get('title'),
            description: formData.get('description') || '',
            dueDate: dueDate,
            dueTime: dueTime,
            dueDateTime: dueDateTime.toISOString(),
            priority: formData.get('priority') || 'medium',
            reminder: formData.get('reminder') === 'on',
            reminderOffset: reminderOffset,
            recurringReminder: formData.get('recurringReminder') === 'on',
            persistentNotification: formData.get('persistentNotification') === 'on',
            completed: false,
            createdAt: new Date().toISOString(),
            reminderShown: false,
            lastReminderTime: null,
            reminderCount: 0
        };
    }

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    toggleTodoStatus(id) {
        const todo = this.todos.find(t => t.id === id);
        if (todo) {
            todo.completed = !todo.completed;
            if (todo.completed) {
                console.log('标记待办事项为完成:', todo.title);
                this.dismissNotification(todo.id);
            } else {
                console.log('标记待办事项为未完成:', todo.title);
            }
            this.saveTodos();
            this.render();
        }
    }

    deleteTodo(id) {
        if (confirm('确定要删除这个待办事项吗？')) {
            this.dismissNotification(id);
            const todo = this.todos.find(t => t.id === id);
            this.todos = this.todos.filter(t => t.id !== id);
            this.saveTodos();
            this.render();
            this.showToast('已删除', '待办事项已删除');
            console.log('删除了待办事项:', todo ? todo.title : id);
        }
    }

    dismissNotification(todoId) {
        console.log('尝试关闭通知:', todoId);
        
        if (this.activeNotifications.has(todoId)) {
            const notification = this.activeNotifications.get(todoId);
            if (notification && typeof notification.close === 'function') {
                try {
                    notification.close();
                    console.log('✓ 已关闭普通通知:', todoId);
                } catch (err) {
                    console.log('关闭普通通知时出错:', err);
                }
            }
            this.activeNotifications.delete(todoId);
        }

        if (this.serviceWorkerRegistration && 'getNotifications' in this.serviceWorkerRegistration) {
            this.serviceWorkerRegistration.getNotifications({ tag: `memo-${todoId}` })
                .then(notifications => {
                    notifications.forEach(notification => {
                        try {
                            notification.close();
                            console.log('✓ 已关闭 Service Worker 通知:', todoId);
                        } catch (err) {
                            console.log('关闭 SW 通知时出错:', err);
                        }
                    });
                })
                .catch(err => {
                    console.log('获取 SW 通知时出错:', err);
                });
        }
    }

    openEditModal(id) {
        const todo = this.todos.find(t => t.id === id);
        if (todo) {
            const editId = document.getElementById('edit-todo-id');
            const editTitle = document.getElementById('edit-todo-title');
            const editDescription = document.getElementById('edit-todo-description');
            const editDueDate = document.getElementById('edit-todo-due-date');
            const editDueTime = document.getElementById('edit-todo-due-time');
            const editPriority = document.getElementById('edit-todo-priority');
            const editReminder = document.getElementById('edit-todo-reminder');
            const editReminderOffset = document.getElementById('edit-todo-reminder-offset');
            const editRecurring = document.getElementById('edit-todo-recurring-reminder');
            const editPersistent = document.getElementById('edit-todo-persistent-notification');
            const editReminderAdvanced = document.getElementById('edit-reminder-advanced');

            if (editId) editId.value = todo.id;
            if (editTitle) editTitle.value = todo.title;
            if (editDescription) editDescription.value = todo.description;
            if (editDueDate) editDueDate.value = todo.dueDate;
            if (editDueTime) editDueTime.value = todo.dueTime || '';
            if (editPriority) editPriority.value = todo.priority;
            if (editReminder) editReminder.checked = todo.reminder;
            if (editReminderOffset) editReminderOffset.value = todo.reminderOffset || '60';
            if (editRecurring) editRecurring.checked = todo.recurringReminder;
            if (editPersistent) editPersistent.checked = todo.persistentNotification;
            
            if (editReminderAdvanced) {
                editReminderAdvanced.style.display = todo.reminder ? 'block' : 'none';
            }
            
            const editModal = document.getElementById('edit-modal');
            if (editModal) {
                editModal.classList.add('show');
            }
        }
    }

    closeEditModal() {
        const editModal = document.getElementById('edit-modal');
        if (editModal) {
            editModal.classList.remove('show');
        }
    }

    getFilteredTodos() {
        const filterStatus = document.getElementById('filter-status');
        const filterPriority = document.getElementById('filter-priority');
        
        const statusValue = filterStatus ? filterStatus.value : 'all';
        const priorityValue = filterPriority ? filterPriority.value : 'all';
        
        const now = new Date();
        let filtered = [...this.todos];

        if (statusValue !== 'all') {
            filtered = filtered.filter(todo => {
                const dueDate = new Date(todo.dueDateTime);
                
                switch (statusValue) {
                    case 'pending':
                        return !todo.completed && dueDate >= now;
                    case 'completed':
                        return todo.completed;
                    case 'overdue':
                        return !todo.completed && dueDate < now;
                    default:
                        return true;
                }
            });
        }

        if (priorityValue !== 'all') {
            filtered = filtered.filter(todo => todo.priority === priorityValue);
        }

        const priorityOrder = { high: 0, medium: 1, low: 2 };
        
        filtered.sort((a, b) => {
            if (a.completed !== b.completed) {
                return a.completed ? 1 : -1;
            }
            
            const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
            if (priorityDiff !== 0) {
                return priorityDiff;
            }
            
            return new Date(a.dueDateTime) - new Date(b.dueDateTime);
        });

        return filtered;
    }

    updateStats() {
        const now = new Date();
        const total = this.todos.length;
        const completed = this.todos.filter(t => t.completed).length;
        const overdue = this.todos.filter(t => !t.completed && new Date(t.dueDateTime) < now).length;
        const pending = total - completed - overdue;

        const totalCount = document.getElementById('total-count');
        const pendingCount = document.getElementById('pending-count');
        const completedCount = document.getElementById('completed-count');
        const overdueCount = document.getElementById('overdue-count');

        if (totalCount) totalCount.textContent = total;
        if (pendingCount) pendingCount.textContent = Math.max(0, pending);
        if (completedCount) completedCount.textContent = completed;
        if (overdueCount) overdueCount.textContent = overdue;
    }

    render() {
        const todoList = document.getElementById('todo-list');
        if (!todoList) return;
        
        const filteredTodos = this.getFilteredTodos();
        
        if (filteredTodos.length === 0) {
            todoList.innerHTML = `
                <div class="empty-state">
                    <p>暂无待办事项，添加一个开始吧！</p>
                </div>
            `;
        } else {
            todoList.innerHTML = filteredTodos.map(todo => this.renderTodoItem(todo)).join('');
        }

        this.updateStats();
        this.bindTodoActions();
    }

    renderTodoItem(todo) {
        const now = new Date();
        const dueDate = new Date(todo.dueDateTime);
        const isOverdue = !todo.completed && dueDate < now;
        const priorityClass = `${todo.priority}-priority`;
        
        const dueDateStr = this.formatDate(dueDate);
        const dueTimeStr = todo.dueTime ? ` ${todo.dueTime}` : '';
        
        let classes = `todo-item ${priorityClass}`;
        if (todo.completed) classes += ' completed';
        if (isOverdue) classes += ' overdue';

        const priorityLabels = { high: '高', medium: '中', low: '低' };
        
        const reminderOffsetLabels = {
            5: '5分钟前',
            15: '15分钟前',
            30: '30分钟前',
            60: '1小时前',
            120: '2小时前',
            1440: '1天前',
            2880: '2天前',
            4320: '3天前'
        };

        let reminderInfo = '';
        if (todo.reminder) {
            const offsetLabel = reminderOffsetLabels[todo.reminderOffset] || `${todo.reminderOffset}分钟前`;
            let reminderDetails = `🔔 ${offsetLabel}提醒`;
            if (todo.recurringReminder) reminderDetails += ' · 每小时重复';
            if (todo.persistentNotification) reminderDetails += ' · 持久化';
            if (todo.reminderCount > 0) reminderDetails += ` (已提醒${todo.reminderCount}次)`;
            
            reminderInfo = `<span class="reminder-info">${reminderDetails}</span>`;
        }

        return `
            <div class="${classes}" data-id="${todo.id}">
                <div class="todo-header">
                    <input type="checkbox" class="todo-checkbox" ${todo.completed ? 'checked' : ''}>
                    <span class="todo-title">${this.escapeHtml(todo.title)}</span>
                    <span class="priority-badge ${todo.priority}">${priorityLabels[todo.priority]}</span>
                </div>
                
                ${todo.description ? `<div class="todo-content"><p class="todo-description">${this.escapeHtml(todo.description)}</p></div>` : ''}
                
                <div class="todo-meta">
                    <span class="todo-due-date ${isOverdue ? 'overdue' : ''}">
                        📅 ${dueDateStr}${dueTimeStr}
                        ${isOverdue ? ' (已过期)' : ''}
                    </span>
                    ${reminderInfo}
                </div>
                
                <div class="todo-actions">
                    <button class="btn-action btn-edit">✏️ 编辑</button>
                    <button class="btn-action btn-delete">🗑️ 删除</button>
                    ${todo.reminder && !todo.completed ? `<button class="btn-action btn-test-reminder">🔔 测试提醒</button>` : ''}
                </div>
            </div>
        `;
    }

    bindTodoActions() {
        const todoItems = document.querySelectorAll('.todo-item');
        
        todoItems.forEach(item => {
            const id = item.dataset.id;
            const checkbox = item.querySelector('.todo-checkbox');
            const editBtn = item.querySelector('.btn-edit');
            const deleteBtn = item.querySelector('.btn-delete');
            const testReminderBtn = item.querySelector('.btn-test-reminder');

            if (checkbox) {
                checkbox.addEventListener('change', () => this.toggleTodoStatus(id));
            }
            if (editBtn) {
                editBtn.addEventListener('click', () => this.openEditModal(id));
            }
            if (deleteBtn) {
                deleteBtn.addEventListener('click', () => this.deleteTodo(id));
            }
            
            if (testReminderBtn) {
                testReminderBtn.addEventListener('click', () => {
                    const todo = this.todos.find(t => t.id === id);
                    if (todo) {
                        console.log('用户点击测试提醒按钮:', todo.title);
                        this.showReminder(todo, true);
                    }
                });
            }
        });
    }

    formatDate(date) {
        const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
        return date.toLocaleDateString('zh-CN', options);
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    startReminderCheck() {
        console.log('启动提醒检查定时器 (每60秒)');
        this.checkReminders();
        this.reminderInterval = setInterval(() => this.checkReminders(), 60000);
    }

    checkReminders() {
        const now = new Date();
        console.log(`[${now.toLocaleTimeString()}] 检查待提醒事项...`);
        
        let remindersChecked = 0;
        let remindersSent = 0;

        this.todos.forEach(todo => {
            if (!todo.reminder || todo.completed) {
                return;
            }

            remindersChecked++;

            const dueDate = new Date(todo.dueDateTime);
            const reminderOffsetMs = todo.reminderOffset * 60 * 1000;
            const reminderStartTime = new Date(dueDate.getTime() - reminderOffsetMs);
            
            const shouldRemindNow = now >= reminderStartTime && now <= dueDate;
            
            if (!shouldRemindNow) {
                return;
            }

            console.log(`  检查: ${todo.title}, 到期时间: ${dueDate.toLocaleString()}`);
            console.log(`    提醒开始时间: ${reminderStartTime.toLocaleString()}`);
            console.log(`    已提醒次数: ${todo.reminderCount || 0}`);
            console.log(`    最后提醒时间: ${todo.lastReminderTime || '从未'}`);
            console.log(`    周期性提醒: ${todo.recurringReminder ? '是' : '否'}`);

            if (!todo.recurringReminder) {
                if (!todo.reminderShown) {
                    console.log('    → 发送一次性提醒');
                    this.showReminder(todo);
                    todo.reminderShown = true;
                    todo.reminderCount = (todo.reminderCount || 0) + 1;
                    todo.lastReminderTime = now.toISOString();
                    this.saveTodos();
                    remindersSent++;
                } else {
                    console.log('    → 已提醒过，跳过');
                }
            } else {
                const lastReminder = todo.lastReminderTime ? new Date(todo.lastReminderTime) : null;
                const oneHourMs = 60 * 60 * 1000;
                
                const hoursSinceLastReminder = lastReminder 
                    ? (now.getTime() - lastReminder.getTime()) / (1000 * 60 * 60)
                    : null;

                console.log(`    距离上次提醒: ${hoursSinceLastReminder !== null ? hoursSinceLastReminder.toFixed(2) + ' 小时' : '从未'}`);
                
                const shouldRemind = !lastReminder || 
                    (now.getTime() - lastReminder.getTime() >= oneHourMs) ||
                    (now >= reminderStartTime && !todo.reminderShown);

                if (shouldRemind) {
                    console.log('    → 发送周期性提醒');
                    this.showReminder(todo);
                    todo.lastReminderTime = now.toISOString();
                    todo.reminderShown = true;
                    todo.reminderCount = (todo.reminderCount || 0) + 1;
                    this.saveTodos();
                    remindersSent++;
                } else {
                    console.log('    → 距离上次提醒不足1小时，跳过');
                }
            }
        });

        if (remindersChecked > 0) {
            console.log(`  检查完成: 检查了 ${remindersChecked} 个事项, 发送了 ${remindersSent} 个提醒`);
        }
    }

    showReminder(todo, isTest = false) {
        const dueDate = new Date(todo.dueDateTime);
        const now = new Date();
        const timeLeftMs = dueDate.getTime() - now.getTime();
        const timeLeftMinutes = Math.round(timeLeftMs / 60000);
        
        let timeText = '';
        let isOverdue = false;
        
        if (timeLeftMinutes <= 0) {
            timeText = '已到期';
            isOverdue = true;
        } else if (timeLeftMinutes < 60) {
            timeText = `${timeLeftMinutes}分钟后`;
        } else if (timeLeftMinutes < 1440) {
            const hours = Math.floor(timeLeftMinutes / 60);
            const minutes = timeLeftMinutes % 60;
            timeText = `${hours}小时${minutes > 0 ? minutes + '分钟' : ''}后`;
        } else {
            const days = Math.floor(timeLeftMinutes / 1440);
            const hours = Math.floor((timeLeftMinutes % 1440) / 60);
            timeText = `${days}天${hours > 0 ? hours + '小时' : ''}后`;
        }

        const testPrefix = isTest ? '[测试] ' : '';
        const title = `${testPrefix}📝 备忘录提醒`;
        const message = `${todo.title} - ${timeText}到期${isOverdue ? ' ⚠️ 请尽快处理！' : ''}`;
        
        console.log('========================================');
        console.log(`${isTest ? '[测试] ' : ''}发送提醒:`);
        console.log('  标题:', todo.title);
        console.log('  消息:', message);
        console.log('  持久化:', todo.persistentNotification ? '是' : '否');
        console.log('========================================');

        this.showPersistentToast(title, message, todo);

        if (!('Notification' in window)) {
            console.log('✗ 浏览器不支持 Notification API');
            this.showToast('提示', '您的浏览器不支持系统通知，请使用页面内提醒');
            return;
        }

        if (Notification.permission !== 'granted') {
            console.log('✗ 通知权限未授权:', Notification.permission);
            
            if (Notification.permission === 'default') {
                console.log('尝试请求通知权限...');
                Notification.requestPermission().then(permission => {
                    console.log('权限请求结果:', permission);
                    if (permission === 'granted') {
                        this.notificationPermission = 'granted';
                        this.showSystemNotification(todo, timeText, isOverdue, isTest);
                    } else {
                        this.showToast('提示', '通知权限被拒绝，仅显示页面内提醒');
                    }
                });
            } else {
                this.showToast('提示', '通知权限被拒绝，请在浏览器设置中允许通知');
            }
            return;
        }

        this.showSystemNotification(todo, timeText, isOverdue, isTest);
    }

    async showSystemNotification(todo, timeText, isOverdue, isTest = false) {
        console.log('========================================');
        console.log('📢 准备显示系统通知...');
        console.log('========================================');
        
        const testPrefix = isTest ? '[测试] ' : '';
        const title = `${testPrefix}备忘录提醒`;
        
        let body = `${todo.title}\n${timeText}到期`;
        if (isOverdue) {
            body += '\n⚠️ 请尽快处理！';
        }
        if (todo.description) {
            body += `\n${todo.description}`;
        }

        console.log('  通知标题:', title);
        console.log('  通知内容:', body.replace(/\n/g, ' | '));
        console.log('  是否file协议:', this.isFileProtocol);

        const isWindows = navigator.userAgent.includes('Windows');
        console.log('  是否Windows系统:', isWindows);

        const baseOptions = {
            body: body,
            tag: `memo-${todo.id}`,
            renotify: true,
            silent: false,
            timestamp: Date.now(),
            data: {
                todoId: todo.id,
                todoTitle: todo.title,
                url: window.location.href
            }
        };

        const windowsOptimizedOptions = {
            ...baseOptions,
            requireInteraction: todo.persistentNotification && !isTest,
            icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Crect width="100" height="100" fill="%236366f1"/%3E%3Ctext y=".9em" font-size="60" fill="white" x="20"%3E📝%3C/text%3E%3C/svg%3E',
            badge: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Ccircle cx="12" cy="12" r="12" fill="%236366f1"/%3E%3C/svg%3E',
            vibrate: [200, 100, 200]
        };

        const simpleOptions = {
            ...baseOptions,
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📝</text></svg>'
        };

        console.log('  通知选项:');
        console.log('    - tag:', windowsOptimizedOptions.tag);
        console.log('    - requireInteraction:', windowsOptimizedOptions.requireInteraction);
        console.log('    - renotify:', windowsOptimizedOptions.renotify);

        let notificationSent = false;

        try {
            if (this.serviceWorkerRegistration && 'showNotification' in this.serviceWorkerRegistration) {
                console.log('🔄 尝试使用 Service Worker 显示通知 (推荐)...');
                
                try {
                    console.log('  使用 Windows 优化选项...');
                    await this.serviceWorkerRegistration.showNotification(title, windowsOptimizedOptions);
                    console.log('✅ Service Worker 通知显示成功!');
                    console.log('💡 该通知应该出现在 Windows 通知中心');
                    console.log('💡 如果没有显示，请检查:');
                    console.log('   1. Windows 设置 -> 系统 -> 通知');
                    console.log('   2. 确保允许来自浏览器的通知');
                    console.log('   3. 确保通知被设置为"横幅+操作中心"');
                    
                    notificationSent = true;
                    return;
                } catch (swError) {
                    console.log('❌ Service Worker 通知失败:', swError.message);
                    console.log('🔄 尝试使用简化选项...');
                    
                    try {
                        await this.serviceWorkerRegistration.showNotification(title, simpleOptions);
                        console.log('✅ 使用简化选项显示成功!');
                        notificationSent = true;
                        return;
                    } catch (simpleSwError) {
                        console.log('❌ 简化选项也失败:', simpleSwError.message);
                    }
                }
            } else {
                console.log('⚠️ Service Worker 不可用');
                if (this.isFileProtocol) {
                    console.log('⚠️ 原因: 当前使用 file:// 协议');
                    console.log('💡 解决方案: 使用本地服务器运行 (如 npx serve .)');
                }
            }

            console.log('🔄 尝试使用普通 Notification API...');
            notificationSent = await this.showRegularNotification(title, windowsOptimizedOptions, simpleOptions, todo, isWindows);

        } catch (error) {
            console.log('❌ 显示通知时发生错误:', error);
            console.log('错误详情:', error.message);
        }

        if (!notificationSent) {
            console.log('⚠️ 所有通知方式都失败了');
            console.log('💡 可能的解决方案:');
            console.log('   1. 确保使用 HTTP/HTTPS 协议 (不是 file://)');
            console.log('   2. 检查浏览器通知权限');
            console.log('   3. 检查 Windows 通知设置');
            this.showToast('提醒', `${todo.title} - ${timeText}到期`);
        }
    }

    async showRegularNotification(title, windowsOptions, simpleOptions, todo, isWindows) {
        console.log('📢 使用普通 Notification API 显示通知...');
        
        let notification = null;
        let success = false;

        try {
            console.log('  尝试使用 Windows 优化选项...');
            console.log('  选项详情:', JSON.stringify({
                body: windowsOptions.body.substring(0, 50),
                tag: windowsOptions.tag,
                requireInteraction: windowsOptions.requireInteraction
            }));
            
            notification = new Notification(title, windowsOptions);
            console.log('✅ 普通通知创建成功 (Windows优化选项)');
            
            if (isWindows) {
                console.log('💡 Windows系统提示:');
                console.log('   - 通知应该显示在右下角');
                console.log('   - 如果设置了持久化通知，需要手动关闭');
                console.log('   - 检查 Windows 通知中心 (Win+A)');
            }
            
            success = true;

        } catch (windowsErr) {
            console.log('❌ Windows优化选项失败:', windowsErr.message);
            console.log('🔄 尝试使用简化选项...');
            
            try {
                notification = new Notification(title, simpleOptions);
                console.log('✅ 使用简化选项创建通知成功');
                success = true;
                
            } catch (simpleErr) {
                console.log('❌ 简化选项也失败:', simpleErr.message);
                
                if (simpleErr.name === 'TypeError') {
                    console.log('🔄 尝试最简化选项...');
                    try {
                        const minimalOptions = {
                            body: simpleOptions.body
                        };
                        notification = new Notification(title, minimalOptions);
                        console.log('✅ 使用最简化选项创建通知成功');
                        success = true;
                    } catch (minimalErr) {
                        console.log('❌ 所有选项都失败:', minimalErr.message);
                    }
                }
            }
        }

        if (notification) {
            this.activeNotifications.set(todo.id, notification);
            
            notification.onclick = (event) => {
                console.log('👆 通知被点击:', todo.title);
                event.preventDefault();
                window.focus();
                this.highlightTodo(todo.id);
                notification.close();
            };
            
            notification.onshow = () => {
                console.log('👀 通知已显示在屏幕上');
                console.log('💡 如果没有看到，请检查:');
                console.log('   - Windows 通知设置');
                console.log('   - 浏览器通知设置');
                console.log('   - 是否有免打扰模式');
            };
            
            notification.onclose = () => {
                console.log('🔕 通知被关闭:', todo.title);
                this.activeNotifications.delete(todo.id);
            };
            
            notification.onerror = (error) => {
                console.log('❌ 通知显示错误:', error);
            };
        }

        return success;
    }

    highlightTodo(todoId) {
        console.log('高亮显示待办事项:', todoId);
        
        const todoElement = document.querySelector(`[data-id="${todoId}"]`);
        if (todoElement) {
            console.log('✓ 找到待办事项元素');
            
            todoElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            todoElement.style.animation = 'highlight 2s ease';
            todoElement.style.backgroundColor = 'rgba(99, 102, 241, 0.2)';
            
            setTimeout(() => {
                todoElement.style.animation = '';
                todoElement.style.backgroundColor = '';
            }, 2000);
        } else {
            console.log('✗ 未找到待办事项元素');
        }
    }

    showPersistentToast(title, message, todo) {
        const toast = document.getElementById('notification-toast');
        const toastTitle = document.getElementById('toast-title');
        const toastMessage = document.getElementById('toast-message');

        if (!toast || !toastTitle || !toastMessage) return;

        toastTitle.textContent = title;
        toastMessage.textContent = message;
        
        toast.classList.add('show');
        
        if (todo.persistentNotification) {
            toast.classList.add('persistent');
            console.log('页面内通知设置为持久化，不会自动消失');
        } else {
            toast.classList.remove('persistent');
            setTimeout(() => {
                toast.classList.remove('show');
            }, 10000);
        }
    }

    showToast(title, message) {
        const toast = document.getElementById('notification-toast');
        const toastTitle = document.getElementById('toast-title');
        const toastMessage = document.getElementById('toast-message');

        if (!toast || !toastTitle || !toastMessage) return;

        toastTitle.textContent = title;
        toastMessage.textContent = message;
        
        toast.classList.remove('persistent');
        toast.classList.add('show');

        setTimeout(() => {
            toast.classList.remove('show');
        }, 5000);
    }

    updateDiagnosticPanel() {
        console.log('📊 更新诊断面板...');
        
        const protocolEl = document.getElementById('diag-protocol');
        const notificationEl = document.getElementById('diag-notification');
        const swEl = document.getElementById('diag-sw');
        const permissionEl = document.getElementById('diag-permission');
        const tipsList = document.getElementById('diag-tips-list');

        if (!protocolEl || !notificationEl || !swEl || !permissionEl || !tipsList) {
            console.log('⚠️ 诊断面板元素未找到');
            return;
        }

        const isSecureContext = window.isSecureContext;
        const hasNotification = 'Notification' in window;
        const hasServiceWorker = 'serviceWorker' in navigator;
        const swRegistered = !!this.serviceWorkerRegistration;
        const permission = hasNotification ? Notification.permission : 'unsupported';

        const tips = [];

        protocolEl.textContent = window.location.protocol;
        protocolEl.className = 'diagnostic-value';
        if (this.isFileProtocol) {
            protocolEl.classList.add('error');
            tips.push({
                icon: '⚠️',
                text: '使用file://协议，这会导致通知功能受限',
                solution: '请使用本地服务器运行，例如: npx serve .'
            });
        } else if (isSecureContext) {
            protocolEl.classList.add('success');
        }

        notificationEl.textContent = hasNotification ? '✓ 支持' : '✗ 不支持';
        notificationEl.className = 'diagnostic-value';
        if (hasNotification) {
            notificationEl.classList.add('success');
        } else {
            notificationEl.classList.add('error');
            tips.push({
                icon: '❌',
                text: '浏览器不支持 Notification API',
                solution: '请使用现代浏览器如 Chrome、Edge、Firefox'
            });
        }

        if (swRegistered) {
            swEl.textContent = '✓ 已注册';
            swEl.className = 'diagnostic-value success';
        } else if (hasServiceWorker) {
            swEl.textContent = '○ 可用';
            swEl.className = 'diagnostic-value';
        } else {
            swEl.textContent = '✗ 不支持';
            swEl.className = 'diagnostic-value error';
        }

        permissionEl.className = 'diagnostic-value';
        switch (permission) {
            case 'granted':
                permissionEl.textContent = '✓ 已授权';
                permissionEl.classList.add('success');
                break;
            case 'denied':
                permissionEl.textContent = '✗ 已拒绝';
                permissionEl.classList.add('error');
                tips.push({
                    icon: '🔒',
                    text: '通知权限被拒绝',
                    solution: '请在浏览器设置中允许通知，然后刷新页面'
                });
                break;
            case 'default':
                permissionEl.textContent = '○ 未授权';
                permissionEl.classList.add('warning');
                tips.push({
                    icon: '💡',
                    text: '通知权限未授权',
                    solution: '点击"检查权限"按钮请求授权'
                });
                break;
            default:
                permissionEl.textContent = '未知';
        }

        const isWindows = navigator.userAgent.includes('Windows');
        if (isWindows && permission === 'granted') {
            tips.push({
                icon: '💻',
                text: 'Windows系统配置检查',
                solution: '确保Windows设置 > 系统 > 通知中允许来自浏览器的通知'
            });
        }

        if (tips.length === 0) {
            tips.push({
                icon: '✅',
                text: '所有配置正常',
                solution: '通知功能应该可以正常工作，点击"测试通知"按钮验证'
            });
        }

        tipsList.innerHTML = tips.map(tip => `
            <li>
                <strong>${tip.icon} ${tip.text}</strong>
                <br><small>${tip.solution}</small>
            </li>
        `).join('');

        console.log('✅ 诊断面板已更新');
    }

    async testNotification() {
        console.log('🧪 执行通知测试...');
        
        const testTodo = {
            id: 'test-' + Date.now(),
            title: '测试通知',
            description: '这是一个测试通知，用于验证通知功能是否正常工作',
            dueDateTime: new Date(Date.now() + 60000).toISOString(),
            reminder: true,
            persistentNotification: false,
            reminderCount: 0,
            lastReminderTime: null
        };

        this.showReminder(testTodo, true);
        this.updateDiagnosticPanel();
    }

    async requestPermission() {
        console.log('🔒 请求通知权限...');
        
        if (!('Notification' in window)) {
            this.showToast('错误', '您的浏览器不支持通知功能');
            return;
        }

        if (Notification.permission === 'granted') {
            this.showToast('已授权', '通知权限已授权');
            this.updateDiagnosticPanel();
            return;
        }

        try {
            const permission = await Notification.requestPermission();
            this.notificationPermission = permission;
            
            if (permission === 'granted') {
                console.log('✅ 通知权限授权成功');
                this.showToast('成功', '通知权限已授权');
                
                if (!this.serviceWorkerRegistration && !this.isFileProtocol && 'serviceWorker' in navigator) {
                    console.log('🔄 尝试重新注册 Service Worker...');
                    await this.setupServiceWorker();
                }
            } else {
                console.log('❌ 通知权限被拒绝:', permission);
                this.showToast('提示', '通知权限被拒绝，请在浏览器设置中允许');
            }
            
            this.updateDiagnosticPanel();
            
        } catch (error) {
            console.log('❌ 请求通知权限时出错:', error);
            this.showToast('错误', '请求权限时出错: ' + error.message);
        }
    }

    async refreshServiceWorker() {
        console.log('🔄 刷新 Service Worker...');
        
        if (this.isFileProtocol) {
            this.showToast('提示', 'file://协议不支持Service Worker');
            return;
        }

        if (!('serviceWorker' in navigator)) {
            this.showToast('错误', '浏览器不支持Service Worker');
            return;
        }

        try {
            const registrations = await navigator.serviceWorker.getRegistrations();
            console.log('找到', registrations.length, '个已注册的Service Worker');
            
            for (const registration of registrations) {
                console.log('注销:', registration.scope);
                await registration.unregister();
            }
            
            this.serviceWorkerRegistration = null;
            
            console.log('🔄 重新注册 Service Worker...');
            await this.setupServiceWorker();
            
            this.showToast('成功', 'Service Worker已刷新');
            this.updateDiagnosticPanel();
            
        } catch (error) {
            console.log('❌ 刷新Service Worker时出错:', error);
            this.showToast('错误', '刷新失败: ' + error.message);
        }
    }
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        console.log('页面加载完成，准备初始化应用...');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM 加载完成，初始化 TodoApp...');
    window.todoApp = new TodoApp();
    
    setTimeout(() => {
        if (window.todoApp) {
            window.todoApp.updateDiagnosticPanel();
        }
    }, 1000);
});
