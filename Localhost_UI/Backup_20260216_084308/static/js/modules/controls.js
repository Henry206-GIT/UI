/**
 * Controls Module
 *
 * Handles campaign control actions including:
 * - Toggling campaign pause/resume
 * - Starting campaigns
 * - Blacklist management
 * - Updating pause reasons
 */

import { currentCampaigns } from './state.js';
import { loadCampaigns } from './api.js';

// Kampagne pausieren/fortsetzen
export async function toggleCampaign(campaignId, currentStatus) {
    try {
        const response = await fetch(`/api/campaign/${campaignId}/toggle`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (result.success) {
            // SOFORT currentCampaigns lokal aktualisieren für instant UI-Feedback
            const campaign = currentCampaigns.find(c => c.index === campaignId);
            if (campaign) {
                campaign.status = result.new_status;
                if (result.new_status === 'paused') {
                    campaign.paused_by = 'Manual pause by user';
                    campaign.pause_reason = '';
                } else {
                    campaign.paused_by = null;
                    campaign.pause_reason = null;
                }
            }

            // Dann volle Daten vom Backend laden
            await loadCampaigns();
        } else {
            console.error('Fehler beim Toggle:', result.error);
            alert('Fehler beim Ändern des Kampagnen-Status');
        }
    } catch (error) {
        console.error('Fehler beim Toggle der Kampagne:', error);
        alert('Fehler beim Ändern des Kampagnen-Status');
    }
}

// Kampagne starten (von not_started zu active)
export async function startCampaign(campaignId) {
    try {
        const response = await fetch(`/api/campaign/${campaignId}/start`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (result.success) {
            // SOFORT currentCampaigns lokal aktualisieren für instant UI-Feedback
            const campaign = currentCampaigns.find(c => c.index === campaignId);
            if (campaign) {
                campaign.status = result.new_status;
                campaign.paused_by = null;
                campaign.pause_reason = null;
            }

            // Dann volle Daten vom Backend laden
            await loadCampaigns();
        } else {
            console.error('Fehler beim Starten:', result.error);
            alert('Fehler beim Starten der Kampagne: ' + (result.error || 'Unbekannter Fehler'));
        }
    } catch (error) {
        console.error('Fehler beim Starten der Kampagne:', error);
        alert('Fehler beim Starten der Kampagne');
    }
}

export async function toggleBlacklist(campaignId, currentStatus) {
    try {
        const response = await fetch(`/api/campaign/${campaignId}/blacklist`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (result.success) {
            // Volle Daten vom Backend laden
            await loadCampaigns();
        } else {
            console.error('Fehler beim Blacklist-Toggle:', result.error);
            alert('Fehler: ' + (result.error || 'Unbekannter Fehler'));
        }
    } catch (error) {
        console.error('Fehler beim Blacklist-Toggle:', error);
        alert('Fehler beim Ändern der Blacklist');
    }
}

// Pausierungs-Grund aktualisieren
export async function updatePauseReason(campaignId, reason) {
    try {
        const response = await fetch(`/api/campaign/${campaignId}/pause-reason`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ reason: reason })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (!result.success) {
            console.error('Fehler beim Speichern des Grundes:', result.error);
        }
    } catch (error) {
        console.error('Fehler beim Speichern des Pausierungs-Grundes:', error);
    }
}
