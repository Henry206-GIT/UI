/**
 * UI Module
 *
 * Handles general UI functionality including:
 * - Campaign card toggle/expand
 * - Timestamp updates
 * - Error displays
 * - Auto-refresh management
 */

import { expandedCampaigns, setIsInputFocused, updateInterval, setUpdateInterval } from './state.js';
import { loadCampaigns } from './api.js';

// Toggle campaign card collapse/expand
export function toggleCampaignCard(campaignId) {
    // Get the specific campaign card by its unique ID
    const card = document.getElementById(`campaign-card-${campaignId}`);

    if (!card) {
        console.error('Card not found for campaign:', campaignId);
        return;
    }

    // Check current state
    const isCurrentlyOpen = card.classList.contains('is-open');

    // Toggle the state
    if (isCurrentlyOpen) {
        // Close it
        card.classList.remove('is-open');
        expandedCampaigns.delete(campaignId);
    } else {
        // Open it
        card.classList.add('is-open');
        expandedCampaigns.add(campaignId);
    }

    // Update aria-expanded for accessibility
    const header = card.querySelector('.campaign-header-clickable');
    if (header) {
        header.setAttribute('aria-expanded', !isCurrentlyOpen ? 'true' : 'false');
    }

    console.log(`Campaign ${campaignId} is now ${!isCurrentlyOpen ? 'open' : 'closed'}`);
    console.log('Expanded campaigns:', Array.from(expandedCampaigns));
}

// Handle keyboard navigation for campaign cards
export function handleCardKeydown(event, campaignId) {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleCampaignCard(campaignId);
    }
}

// Zeitstempel aktualisieren
export function updateTimestamp(timestamp) {
    const date = new Date(timestamp);
    const timeElement = document.getElementById('lastUpdate');
    if (timeElement) {
        timeElement.textContent = date.toLocaleString('de-DE');
        timeElement.setAttribute('datetime', date.toISOString());
    }
}

// Fehler anzeigen
export function showError() {
    const container = document.getElementById('campaignsList');
    container.innerHTML = `
        <div class="error" role="alert">
            <svg class="icon icon-lg"><use href="#icon-alert"/></svg>
            <p>Fehler beim Laden der Daten</p>
        </div>
    `;
}

// Auto-Refresh pausieren (z.B. beim Tippen)
export function pauseAutoRefresh() {
    setIsInputFocused(true);
    if (updateInterval) {
        clearInterval(updateInterval);
        setUpdateInterval(null);
    }
}

// Auto-Refresh fortsetzen
export function resumeAutoRefresh() {
    setIsInputFocused(false);
    if (!updateInterval) {
        setUpdateInterval(setInterval(loadCampaigns, 5000));
    }
}

// Auto-Refresh starten
export function startAutoRefresh() {
    loadCampaigns(); // Sofort laden
    setUpdateInterval(setInterval(loadCampaigns, 5000)); // Alle 5 Sekunden
}

