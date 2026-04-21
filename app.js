class TodoApp {
    constructor() {
        this.todos = this.loadTodos();
        this.reminderInterval = null;
        this.activeNotifications = new Map();
        this.serviceWorkerRegistration = null;
        this.init();
    }

    async init() {
        this.bindEvents();
        this.render();
        this.startReminderCheck();
        this.setDefaultDate();
        this.setupToggleReminderSettings();
        await this.registerServiceWorker();
        this.requestNotificationPermission();
    }

    async registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                this.serviceWorkerRegistration = await navigator.serviceWorker.register('sw.js');
                console.log('Service Worker 注册成功:', this.serviceWorkerRegistration);
            } catch (error) {
                console.log('Service Worker 注册失败:', error);
            }
        }
    }

    requestNotificationPermission() {
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().then(permission => {
                console.log('通知权限:', permission);
            });
        }
    }

    setDefaultDate() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('todo-due-date').value = today;
        document.getElementById('todo-due-date').min = today;
    }

    setupToggleReminderSettings() {
        const reminderCheckbox = document.getElementById('todo-reminder');
        const reminderAdvanced = document.getElementById('reminder-advanced');
        const editReminderCheckbox = document.getElementById('edit-todo-reminder');
        const editReminderAdvanced = document.getElementById('edit-reminder-advanced');

        const toggleVisibility = (checkbox, advanced) => {
            if (checkbox.checked) {
                advanced.style.display = 'block';
            } else {
                advanced.style.display = 'none';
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
        const stored = localStorage.getItem('memo-todos');
        return stored ? JSON.parse(stored) : [];
    }

    saveTodos() {
        localStorage.setItem('memo-todos', JSON.stringify(this.todos));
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

        todoForm.addEventListener('submit', (e) => this.handleAddTodo(e));
        editForm.addEventListener('submit', (e) => this.handleEditTodo(e));
        
        closeBtn.addEventListener('click', () => this.closeEditModal());
        modal.addEventListener('click', (e) => {
            if (e.target === modal) this.closeEditModal();
        });

        filterStatus.addEventListener('change', () => this.render());
        filterPriority.addEventListener('change', () => this.render());

        toastClose.addEventListener('click', () => {
            notificationToast.classList.remove('show');
        });

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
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
        document.getElementById('todo-reminder').checked = true;
        document.getElementById('todo-recurring-reminder').checked = true;
        document.getElementById('todo-persistent-notification').checked = true;
        this.setupToggleReminderSettings();
        
        this.showToast('成功', '待办事项已添加');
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
            lastReminderTime: null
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
                this.dismissNotification(todo.id);
            }
            this.saveTodos();
            this.render();
        }
    }

    deleteTodo(id) {
        if (confirm('确定要删除这个待办事项吗？')) {
            this.dismissNotification(id);
            this.todos = this.todos.filter(t => t.id !== id);
            this.saveTodos();
            this.render();
            this.showToast('已删除', '待办事项已删除');
        }
    }

    dismissNotification(todoId) {
        if (this.activeNotifications.has(todoId)) {
            const notification = this.activeNotifications.get(todoId);
            if (notification && typeof notification.close === 'function') {
                notification.close();
            }
            this.activeNotifications.delete(todoId);
        }
    }

    openEditModal(id) {
        const todo = this.todos.find(t => t.id === id);
        if (todo) {
            document.getElementById('edit-todo-id').value = todo.id;
            document.getElementById('edit-todo-title').value = todo.title;
            document.getElementById('edit-todo-description').value = todo.description;
            document.getElementById('edit-todo-due-date').value = todo.dueDate;
            document.getElementById('edit-todo-due-time').value = todo.dueTime || '';
            document.getElementById('edit-todo-priority').value = todo.priority;
            document.getElementById('edit-todo-reminder').checked = todo.reminder;
            document.getElementById('edit-todo-reminder-offset').value = todo.reminderOffset || '60';
            document.getElementById('edit-todo-recurring-reminder').checked = todo.recurringReminder;
            document.getElementById('edit-todo-persistent-notification').checked = todo.persistentNotification;
            
            const editReminderAdvanced = document.getElementById('edit-reminder-advanced');
            if (todo.reminder) {
                editReminderAdvanced.style.display = 'block';
            } else {
                editReminderAdvanced.style.display = 'none';
            }
            
            document.getElementById('edit-modal').classList.add('show');
        }
    }

    closeEditModal() {
        document.getElementById('edit-modal').classList.remove('show');
    }

    getFilteredTodos() {
        const filterStatus = document.getElementById('filter-status').value;
        const filterPriority = document.getElementById('filter-priority').value;
        const now = new Date();

        let filtered = [...this.todos];

        if (filterStatus !== 'all') {
            filtered = filtered.filter(todo => {
                const dueDate = new Date(todo.dueDateTime);
                
                switch (filterStatus) {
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

        if (filterPriority !== 'all') {
            filtered = filtered.filter(todo => todo.priority === filterPriority);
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

        document.getElementById('total-count').textContent = total;
        document.getElementById('pending-count').textContent = Math.max(0, pending);
        document.getElementById('completed-count').textContent = completed;
        document.getElementById('overdue-count').textContent = overdue;
    }

    render() {
        const todoList = document.getElementById('todo-list');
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
            reminderInfo = `<span class="reminder-info">🔔 ${offsetLabel}提醒${todo.recurringReminder ? ' · 每小时重复' : ''}${todo.persistentNotification ? ' · 持久化' : ''}</span>`;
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

            checkbox.addEventListener('change', () => this.toggleTodoStatus(id));
            editBtn.addEventListener('click', () => this.openEditModal(id));
            deleteBtn.addEventListener('click', () => this.deleteTodo(id));
            
            if (testReminderBtn) {
                testReminderBtn.addEventListener('click', () => {
                    const todo = this.todos.find(t => t.id === id);
                    if (todo) {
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
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    startReminderCheck() {
        this.checkReminders();
        this.reminderInterval = setInterval(() => this.checkReminders(), 60000);
    }

    checkReminders() {
        const now = new Date();
        
        this.todos.forEach(todo => {
            if (!todo.reminder || todo.completed) {
                return;
            }

            const dueDate = new Date(todo.dueDateTime);
            const reminderOffsetMs = todo.reminderOffset * 60 * 1000;
            const reminderStartTime = new Date(dueDate.getTime() - reminderOffsetMs);
            
            const shouldRemindNow = now >= reminderStartTime && now <= dueDate;
            
            if (!shouldRemindNow) {
                return;
            }

            if (!todo.recurringReminder) {
                if (!todo.reminderShown) {
                    this.showReminder(todo);
                    todo.reminderShown = true;
                    this.saveTodos();
                }
            } else {
                const lastReminder = todo.lastReminderTime ? new Date(todo.lastReminderTime) : null;
                const oneHourMs = 60 * 60 * 1000;
                
                const shouldRemind = !lastReminder || 
                    (now.getTime() - lastReminder.getTime() >= oneHourMs) ||
                    (now >= reminderStartTime && !todo.reminderShown);

                if (shouldRemind) {
                    this.showReminder(todo);
                    todo.lastReminderTime = now.toISOString();
                    todo.reminderShown = true;
                    this.saveTodos();
                }
            }
        });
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

        const title = isTest ? '🔔 [测试] 备忘录提醒' : '🔔 备忘录提醒';
        const message = `${todo.title} - ${timeText}到期${isOverdue ? ' ⚠️' : ''}`;
        
        this.showPersistentToast(title, message, todo);

        if ('Notification' in window && Notification.permission === 'granted') {
            this.showSystemNotification(todo, timeText, isOverdue, isTest);
        } else if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    this.showSystemNotification(todo, timeText, isOverdue, isTest);
                }
            });
        }
    }

    showSystemNotification(todo, timeText, isOverdue, isTest = false) {
        const title = isTest ? '[测试] 备忘录提醒' : '备忘录提醒';
        const body = `${todo.title}\n${timeText}到期${isOverdue ? ' - 请尽快处理！' : ''}`;
        
        const options = {
            body: body,
            icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📝</text></svg>',
            tag: `memo-${todo.id}`,
            requireInteraction: todo.persistentNotification && !isTest,
            renotify: true,
            silent: false
        };

        try {
            if (this.serviceWorkerRegistration && 'showNotification' in this.serviceWorkerRegistration) {
                this.serviceWorkerRegistration.showNotification(title, options)
                    .then(() => {
                        console.log('Service Worker 通知已显示');
                    })
                    .catch(err => {
                        console.log('Service Worker 通知失败，使用普通通知:', err);
                        this.showRegularNotification(title, options, todo);
                    });
            } else {
                this.showRegularNotification(title, options, todo);
            }
        } catch (err) {
            console.log('通知显示失败:', err);
            this.showRegularNotification(title, options, todo);
        }
    }

    showRegularNotification(title, options, todo) {
        try {
            const notification = new Notification(title, options);
            
            this.activeNotifications.set(todo.id, notification);
            
            notification.onclick = () => {
                window.focus();
                this.highlightTodo(todo.id);
                notification.close();
            };
            
            notification.onclose = () => {
                this.activeNotifications.delete(todo.id);
            };
        } catch (err) {
            console.log('普通通知显示失败:', err);
        }
    }

    highlightTodo(todoId) {
        const todoElement = document.querySelector(`[data-id="${todoId}"]`);
        if (todoElement) {
            todoElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            todoElement.style.animation = 'highlight 2s ease';
            
            setTimeout(() => {
                todoElement.style.animation = '';
            }, 2000);
        }
    }

    showPersistentToast(title, message, todo) {
        const toast = document.getElementById('notification-toast');
        const toastTitle = document.getElementById('toast-title');
        const toastMessage = document.getElementById('toast-message');

        toastTitle.textContent = title;
        toastMessage.textContent = message;
        
        toast.classList.add('show');
        
        if (!todo.persistentNotification) {
            setTimeout(() => {
                toast.classList.remove('show');
            }, 10000);
        }
    }

    showToast(title, message) {
        const toast = document.getElementById('notification-toast');
        const toastTitle = document.getElementById('toast-title');
        const toastMessage = document.getElementById('toast-message');

        toastTitle.textContent = title;
        toastMessage.textContent = message;
        
        toast.classList.add('show');

        setTimeout(() => {
            toast.classList.remove('show');
        }, 5000);
    }
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    new TodoApp();
});
