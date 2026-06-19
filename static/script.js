document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allReleaseNotes = [];
    let activeFilter = 'all';
    let searchQuery = '';
    
    // DOM Elements
    const notesContainer = document.getElementById('notes-container');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = refreshBtn.querySelector('i');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const typeFilters = document.getElementById('type-filters');
    const loader = document.getElementById('loader');
    const errorContainer = document.getElementById('error-container');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const emptyState = document.getElementById('empty-state');
    
    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const closeModalBtn = document.getElementById('close-modal');
    const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
    const submitTweetBtn = document.getElementById('submit-tweet-btn');
    
    // Emoji mapping for tweets
    const emojiMap = {
        'Feature': '🚀',
        'Announcement': '📢',
        'Change': '⚙️',
        'Issue': '⚠️',
        'Breaking': '🚨',
        'Update': '📝'
    };

    // Initialize Lucide Icons
    lucide.createIcons();

    // Fetch Release Notes from API
    async function fetchReleaseNotes() {
        showLoader();
        hideError();
        hideEmptyState();
        notesContainer.innerHTML = '';
        
        // Add rotation animation to the refresh icon
        refreshIcon.classList.add('icon-spin');
        refreshBtn.disabled = true;

        try {
            const response = await fetch('/api/release-notes');
            const result = await response.json();
            
            if (result.status === 'success') {
                allReleaseNotes = result.data;
                renderReleaseNotes();
                showToast('Release notes loaded successfully', 'success');
            } else {
                throw new Error(result.message || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error(error);
            showError(error.message);
            showToast('Failed to refresh data', 'error');
        } finally {
            // Remove rotation animation and re-enable button
            refreshIcon.classList.remove('icon-spin');
            refreshBtn.disabled = false;
            hideLoader();
        }
    }

    // Render Release Notes to DOM with filters applied
    function renderReleaseNotes() {
        notesContainer.innerHTML = '';
        
        let filteredCount = 0;
        
        allReleaseNotes.forEach(entry => {
            // Filter the updates in this entry
            const matchingUpdates = entry.updates.filter(update => {
                // Type Filter
                const matchesType = activeFilter === 'all' || 
                    update.type.toLowerCase() === activeFilter.toLowerCase();
                
                // Search Query Filter
                const searchLower = searchQuery.toLowerCase();
                const matchesSearch = !searchQuery || 
                    entry.date.toLowerCase().includes(searchLower) ||
                    update.type.toLowerCase().includes(searchLower) ||
                    update.text.toLowerCase().includes(searchLower);
                
                return matchesType && matchesSearch;
            });

            if (matchingUpdates.length > 0) {
                filteredCount += matchingUpdates.length;

                // Create Date Group Header
                const dateGroup = document.createElement('div');
                dateGroup.className = 'date-group';

                const dateHeading = document.createElement('div');
                dateHeading.className = 'date-heading';
                dateHeading.innerHTML = `
                    <span class="date-text">${entry.date}</span>
                    <div class="date-line"></div>
                `;
                dateGroup.appendChild(dateHeading);

                // Add each matching update as a card
                matchingUpdates.forEach(update => {
                    const card = createUpdateCard(update, entry);
                    dateGroup.appendChild(card);
                });

                notesContainer.appendChild(dateGroup);
            }
        });

        if (filteredCount === 0) {
            showEmptyState();
        } else {
            hideEmptyState();
        }

        // Re-initialize any dynamic Lucide icons inside new cards
        lucide.createIcons();
    }

    // Helper to create an update card element
    function createUpdateCard(update, entry) {
        const card = document.createElement('div');
        card.className = 'update-card';
        
        const typeClass = `badge-${update.type.toLowerCase()}`;
        const hasValidClass = ['badge-feature', 'badge-announcement', 'badge-change', 'badge-issue', 'badge-breaking'].includes(typeClass);
        const badgeClass = hasValidClass ? typeClass : 'badge-fallback';
        
        card.innerHTML = `
            <div class="card-header-row">
                <span class="type-badge ${badgeClass}">${update.type}</span>
                <div class="card-actions">
                    <button class="action-icon-btn btn-copy-action" title="Copy Content">
                        <i data-lucide="copy"></i>
                    </button>
                    <a href="${entry.link}" target="_blank" class="action-icon-btn" title="Open source page">
                        <i data-lucide="external-link"></i>
                    </a>
                </div>
            </div>
            <div class="card-content-html">
                ${update.html}
            </div>
            <div class="card-footer">
                <button class="tweet-shortcut-btn" title="Tweet about this update">
                    <i data-lucide="twitter"></i>
                    <span>Tweet update</span>
                </button>
            </div>
        `;

        // Event: Copy content
        card.querySelector('.btn-copy-action').addEventListener('click', () => {
            copyToClipboard(update.text, `Copied update text to clipboard!`);
        });

        // Event: Open Tweet Modal
        card.querySelector('.tweet-shortcut-btn').addEventListener('click', () => {
            openTweetModal(update, entry);
        });

        return card;
    }

    // Open Twitter/X Sharing Modal
    function openTweetModal(update, entry) {
        const emoji = emojiMap[update.type] || '📝';
        const prefix = `${emoji} BigQuery ${update.type} (${entry.date}):\n\n`;
        const suffix = `\n\nRead more: ${entry.link}`;
        
        // Calculate remaining space for main update text (X text limit is 280 chars)
        // Note: Twitter counts any URL as 23 characters, but for text area length count we'll count string length.
        const allowedLength = 280 - prefix.length - suffix.length;
        
        let cleanedText = update.text;
        if (cleanedText.length > allowedLength) {
            cleanedText = cleanedText.substring(0, allowedLength - 3) + '...';
        }
        
        const fullTweet = prefix + cleanedText + suffix;
        tweetTextarea.value = fullTweet;
        updateCharCounter();
        
        tweetModal.classList.add('open');
        tweetTextarea.focus();
    }

    // Close Tweet Modal
    function closeTweetModal() {
        tweetModal.classList.remove('open');
    }

    // Update Tweet Char Counter and styling
    function updateCharCounter() {
        const count = tweetTextarea.value.length;
        charCounter.textContent = `${count} / 280`;
        
        charCounter.className = 'char-counter';
        if (count >= 280) {
            charCounter.classList.add('exceeded');
            submitTweetBtn.disabled = true;
        } else if (count >= 250) {
            charCounter.classList.add('warning');
            submitTweetBtn.disabled = false;
        } else {
            submitTweetBtn.disabled = false;
        }
    }

    // Execute Tweet posting (Redirect to X Web Intent)
    function executeTweet() {
        const tweetText = tweetTextarea.value;
        if (tweetText.length > 280) {
            showToast('Tweet text exceeds 280 characters limit', 'error');
            return;
        }
        
        const urlEncodedText = encodeURIComponent(tweetText);
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${urlEncodedText}`;
        
        window.open(twitterIntentUrl, '_blank');
        closeTweetModal();
        showToast('Opened Twitter share page!', 'success');
    }

    // Copy Text to Clipboard helper
    function copyToClipboard(text, successMessage) {
        navigator.clipboard.writeText(text).then(() => {
            showToast(successMessage, 'success');
        }).catch(err => {
            console.error('Could not copy text: ', err);
            showToast('Failed to copy text', 'error');
        });
    }

    // Toast Notification helper
    function showToast(message, type = 'info') {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = `toast-notification show ${type}`;
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // Search and Input Filter Event Listeners
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim();
        if (searchQuery) {
            clearSearchBtn.style.display = 'flex';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderReleaseNotes();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderReleaseNotes();
        searchInput.focus();
    });

    // Category Tags Filter Event Listeners
    typeFilters.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-tag')) {
            // Update active state
            typeFilters.querySelectorAll('.filter-tag').forEach(tag => {
                tag.classList.remove('active');
            });
            e.target.classList.add('active');
            
            // Set active filter
            activeFilter = e.target.getAttribute('data-type');
            renderReleaseNotes();
        }
    });

    // UI Helper Functions
    function showLoader() { loader.style.display = 'flex'; }
    function hideLoader() { loader.style.display = 'none'; }
    function showError(msg) {
        errorContainer.style.display = 'flex';
        errorMessage.textContent = msg || 'Could not load release notes.';
    }
    function hideError() { errorContainer.style.display = 'none'; }
    function showEmptyState() { emptyState.style.display = 'flex'; }
    function hideEmptyState() { emptyState.style.display = 'none'; }

    // Modal Event Bindings
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    submitTweetBtn.addEventListener('click', executeTweet);
    tweetTextarea.addEventListener('input', updateCharCounter);
    
    // Close modal if clicking overlay
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Refresh & Retry Event Bindings
    refreshBtn.addEventListener('click', fetchReleaseNotes);
    retryBtn.addEventListener('click', fetchReleaseNotes);

    // Initial Load
    fetchReleaseNotes();
});
