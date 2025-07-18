import { app } from "/scripts/app.js";

// Load CSS
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = '/extensions/comfyui-notes-sidebar/notes-sidebar.css';
document.head.appendChild(link);

class NotesSidebar {
    constructor() {
        this.notes = [];
        this.activeNote = null;
        this.tabsContainer = null;
        this.contentArea = null;
        this.textArea = null;
        this.isInitialized = false;
        this.sidebarElement = null;
        // Track unsaved changes and content for each note
        this.unsavedChanges = new Map(); // noteName -> boolean
        this.noteContent = new Map(); // noteName -> string (current content)
        this.savedContent = new Map(); // noteName -> string (last saved content)
    }

    async init() {
        await this.loadNotes();
    }

    async createSidebarContent(el) {
        // Ensure the parent element has proper height
        el.style.height = '100%';
        el.style.display = 'flex';
        el.style.flexDirection = 'column';

        // If already initialized, just update the existing content
        if (this.isInitialized && this.sidebarElement) {
            el.innerHTML = '';
            el.appendChild(this.sidebarElement);
            // Refresh the active note content when reopening
            if (this.activeNote) {
                this.loadNoteContent(this.activeNote);
            }
            return;
        }

        // Create new sidebar content
        this.sidebarElement = document.createElement('div');
        this.sidebarElement.className = 'notes-sidebar';

        this.createTabsContainer(this.sidebarElement);
        this.createContentArea(this.sidebarElement);

        el.appendChild(this.sidebarElement);
        this.isInitialized = true;

        // Load notes after creating UI
        await this.loadNotes();
    }

    createTabsContainer(parent) {
        this.tabsContainer = document.createElement('div');
        this.tabsContainer.className = 'notes-tabs-container';

        const newTabBtn = document.createElement('button');
        newTabBtn.textContent = '+';
        newTabBtn.title = 'New Note';
        newTabBtn.className = 'notes-new-tab-btn';
        newTabBtn.onclick = () => this.createNewNote();

        this.tabsContainer.appendChild(newTabBtn);
        parent.appendChild(this.tabsContainer);
    }

    createContentArea(parent) {
        this.contentArea = document.createElement('div');
        this.contentArea.className = 'notes-content-area';

        this.textArea = document.createElement('textarea');
        this.textArea.className = 'notes-textarea';
        this.textArea.placeholder = 'Start typing your notes...';

        // Add event listener to track changes
        this.textArea.addEventListener('input', () => this.onTextAreaChange());

        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'notes-button-container';

        const leftButtonContainer = document.createElement('div');
        leftButtonContainer.className = 'notes-button-group';

        const rightButtonContainer = document.createElement('div');
        rightButtonContainer.className = 'notes-button-group';

        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = 'delete';
        deleteBtn.className = 'notes-btn delete';
        deleteBtn.onclick = () => this.deleteActiveNote();

        const renameBtn = document.createElement('button');
        renameBtn.textContent = 'rename';
        renameBtn.className = 'notes-btn rename';
        renameBtn.onclick = () => this.renameActiveNote();

        const saveBtn = document.createElement('button');
        saveBtn.textContent = 'save';
        saveBtn.className = 'notes-btn save';
        saveBtn.onclick = () => this.saveActiveNote();

        const refreshBtn = document.createElement('button');
        refreshBtn.textContent = 'refresh';
        refreshBtn.className = 'notes-btn refresh';
        refreshBtn.onclick = () => this.refreshNotes();

        leftButtonContainer.appendChild(saveBtn);
        leftButtonContainer.appendChild(renameBtn);
        rightButtonContainer.appendChild(refreshBtn);
        rightButtonContainer.appendChild(deleteBtn);

        buttonContainer.appendChild(leftButtonContainer);
        buttonContainer.appendChild(rightButtonContainer);

        this.contentArea.appendChild(this.textArea);
        this.contentArea.appendChild(buttonContainer);
        parent.appendChild(this.contentArea);
    }

    async loadNotes() {
        try {
            const response = await fetch('/notes_sidebar/list');
            const data = await response.json();
            this.notes = data.notes || [];

            if (this.notes.length > 0 && !this.activeNote) {
                this.activeNote = this.notes[0];
            }

            this.renderTabs();

            // Load content for active note after rendering tabs
            if (this.activeNote) {
                await this.loadNoteContent(this.activeNote);
            }
        } catch (error) {
            console.error('Error loading notes:', error);
        }
    }

    renderTabs() {
        const existingTabs = this.tabsContainer.querySelectorAll('.note-tab');
        existingTabs.forEach(tab => tab.remove());

        this.notes.forEach(noteName => {
            const tab = document.createElement('button');
            const isUnsaved = this.unsavedChanges.get(noteName) || false;
            tab.textContent = noteName + (isUnsaved ? ' *' : '');
            tab.className = `note-tab ${this.activeNote === noteName ? 'active' : ''}`;
            tab.onclick = () => this.selectNote(noteName);

            this.tabsContainer.appendChild(tab);
        });
    }

    async selectNote(noteName) {
        // Save current content before switching
        if (this.activeNote && this.textArea) {
            this.noteContent.set(this.activeNote, this.textArea.value);
        }

        this.activeNote = noteName;
        await this.loadNoteContent(noteName);
        this.renderTabs();
    }

    async loadNoteContent(noteName) {
        try {
            // Check if we have unsaved content for this note
            if (this.noteContent.has(noteName)) {
                // Use the unsaved content
                if (this.textArea) {
                    this.textArea.value = this.noteContent.get(noteName);
                }
            } else {
                // Load from server
                const response = await fetch(`/notes_sidebar/note/${encodeURIComponent(noteName)}`);
                const data = await response.json();
                const content = data.content || '';
                if (this.textArea) {
                    this.textArea.value = content;
                }
                // Store both current and saved content
                this.noteContent.set(noteName, content);
                this.savedContent.set(noteName, content);
            }
        } catch (error) {
            console.error('Error loading note content:', error);
        }
    }

    async saveActiveNote() {
        if (!this.activeNote) return;

        try {
            const content = this.textArea.value;
            const response = await fetch(`/notes_sidebar/note/${encodeURIComponent(this.activeNote)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', },
                body: JSON.stringify({ content: content })
            });

            if (response.ok) {
                console.log('Note saved successfully');
                // Mark as saved
                this.savedContent.set(this.activeNote, content);
                this.noteContent.set(this.activeNote, content);
                this.unsavedChanges.set(this.activeNote, false);
                this.renderTabs(); // Update tab display
            } else {
                console.error('Error saving note');
            }
        } catch (error) {
            console.error('Error saving note:', error);
        }
    }

    async deleteActiveNote() {
        if (!this.activeNote) return;

        if (!confirm(`Are you sure you want to delete "${this.activeNote}"?`)) return;

        try {
            const response = await fetch(`/notes_sidebar/note/${encodeURIComponent(this.activeNote)}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                // Clean up tracking for deleted note
                const deletedNote = this.activeNote;
                this.unsavedChanges.delete(deletedNote);
                this.noteContent.delete(deletedNote);
                this.savedContent.delete(deletedNote);

                await this.refreshNotes();
                // Select the first available note or clear if no notes left
                this.activeNote = this.notes.length > 0 ? this.notes[0] : null;
                if (this.activeNote) {
                    await this.loadNoteContent(this.activeNote);
                } else {
                    this.textArea.value = '';
                }
            }
        } catch (error) {
            console.error('Error deleting note:', error);
        }
    }

    async renameActiveNote() {
        if (!this.activeNote) return;

        const newName = prompt('Enter new note name:', this.activeNote);
        if (!newName || newName === this.activeNote) return;

        try {
            // Check if new name already exists
            if (this.notes.includes(newName)) {
                alert('A note with this name already exists!');
                return;
            }

            // Get current content
            const currentContent = this.textArea.value;

            // Create new note with the content
            const createResponse = await fetch(`/notes_sidebar/note/${encodeURIComponent(newName)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', },
                body: JSON.stringify({ content: currentContent })
            });

            if (createResponse.ok) {
                // Delete old note
                await fetch(`/notes_sidebar/note/${encodeURIComponent(this.activeNote)}`, { method: 'DELETE' });

                // Update tracking maps
                const oldName = this.activeNote;
                const unsavedState = this.unsavedChanges.get(oldName) || false;
                const content = this.noteContent.get(oldName) || currentContent;

                // Remove old tracking
                this.unsavedChanges.delete(oldName);
                this.noteContent.delete(oldName);
                this.savedContent.delete(oldName);

                // Add new tracking
                this.noteContent.set(newName, content);
                this.savedContent.set(newName, currentContent); // The content we just saved
                this.unsavedChanges.set(newName, false); // Just saved, so no unsaved changes

                // Update active note and refresh
                this.activeNote = newName;
                await this.refreshNotes();
                this.renderTabs();
            }
        } catch (error) {
            console.error('Error renaming note:', error);
        }
    }

    async createNewNote() {
        const noteName = prompt('Enter note name:');
        if (!noteName) return;

        try {
            const response = await fetch(`/notes_sidebar/note/${encodeURIComponent(noteName)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', },
                body: JSON.stringify({ content: '' })
            });

            if (response.ok) {
                await this.refreshNotes();
                this.activeNote = noteName;
                this.textArea.value = '';

                // Initialize tracking for new note
                this.noteContent.set(noteName, '');
                this.savedContent.set(noteName, '');
                this.unsavedChanges.set(noteName, false);

                this.renderTabs();
            }
        } catch (error) {
            console.error('Error creating note:', error);
        }
    }

    async refreshNotes() {
        // Preserve current content before refreshing
        if (this.activeNote && this.textArea) {
            this.noteContent.set(this.activeNote, this.textArea.value);
        }

        await this.loadNotes();
    }

    onTextAreaChange() {
        if (!this.activeNote) return;

        const currentContent = this.textArea.value;
        const savedContent = this.savedContent.get(this.activeNote) || '';

        // Update current content
        this.noteContent.set(this.activeNote, currentContent);

        // Check if content has changed from saved version
        const hasUnsavedChanges = currentContent !== savedContent;
        this.unsavedChanges.set(this.activeNote, hasUnsavedChanges);

        // Update tab display
        this.renderTabs();
    }
}

const notesSidebar = new NotesSidebar();

app.registerExtension({
    name: "comfyui.notes.sidebar",
    async setup() {
        await notesSidebar.init();

        app.extensionManager.registerSidebarTab({
            id: "notes",
            icon: "pi pi-book",
            title: "Notes",
            tooltip: "Notes",
            type: "custom",
            render: (el) => {
                notesSidebar.createSidebarContent(el);
            },
        });
    }
});
