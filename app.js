class TodoApp {
    constructor() {
        this.todos = this.loadTodos();
        this.reminderInterval = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.render();
        this.startReminderCheck();
        this.setDefaultDate();
    }

    setDefaultDate() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('todo-due-date').value = today;
        document.getElementById('todo-due-date').min = today;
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

        if ('Notification' in window) {
            Notification.requestPermission();
        }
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
                reminderShown: false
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
        
        return {
            id: this.generateId(),
            title: formData.get('title'),
            description: formData.get('description') || '',
            dueDate: dueDate,
            dueTime: dueTime,
            dueDateTime: dueDateTime.toISOString(),
            priority: formData.get('priority') || 'medium',
            reminder: formData.get('reminder') === 'on',
            completed: false,
            createdAt: new Date().toISOString(),
            reminderShown: false
        };
    }

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    toggleTodoStatus(id) {
        const todo = this.todos.find(t => t.id === id);
        if (todo) {
            todo.completed = !todo.completed;
            this.saveTodos();
            this.render();
        }
    }

    deleteTodo(id) {
        if (confirm('确定要删除这个待办事项吗？')) {
            this.todos = this.todos.filter(t => t.id !== id);
            this.saveTodos();
            this.render();
            this.showToast('已删除', '待办事项已删除');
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
                    ${todo.reminder ? '<span class="todo-reminder-indicator">🔔 提醒已开启</span>' : ''}
                </div>
                
                <div class="todo-actions">
                    <button class="btn-action btn-edit">✏️ 编辑</button>
                    <button class="btn-action btn-delete">🗑️ 删除</button>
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

            checkbox.addEventListener('change', () => this.toggleTodoStatus(id));
            editBtn.addEventListener('click', () => this.openEditModal(id));
            deleteBtn.addEventListener('click', () => this.deleteTodo(id));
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
        const fiveMinutesLater = new Date(now.getTime() + 5 * 60000);

        this.todos.forEach(todo => {
            if (todo.reminder && !todo.completed && !todo.reminderShown) {
                const dueDate = new Date(todo.dueDateTime);
                
                if (dueDate <= fiveMinutesLater && dueDate >= now) {
                    this.showReminder(todo);
                    todo.reminderShown = true;
                    this.saveTodos();
                }
            }
        });
    }

    showReminder(todo) {
        const dueDate = new Date(todo.dueDateTime);
        const timeLeft = Math.round((dueDate - new Date()) / 60000);
        let timeText = '';
        
        if (timeLeft <= 0) {
            timeText = '已到期';
        } else if (timeLeft < 60) {
            timeText = `${timeLeft}分钟后`;
        } else {
            const hours = Math.floor(timeLeft / 60);
            const minutes = timeLeft % 60;
            timeText = `${hours}小时${minutes > 0 ? minutes + '分钟' : ''}后`;
        }

        this.showToast('⏰ 待办事项提醒', `${todo.title} - ${timeText}`);

        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('备忘录提醒', {
                body: `${todo.title} - ${timeText}到期`,
                icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📝</text></svg>'
            });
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

document.addEventListener('DOMContentLoaded', () => {
    new TodoApp();
});
