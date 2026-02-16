/**
 * Search Module
 *
 * Handles campaign search functionality including:
 * - Filtering campaigns by search term
 * - Managing search input state
 * - Handling keyboard shortcuts
 */

import { currentCampaigns, setSearchTerm, setSearchActive } from './state.js';
import { renderCampaigns } from './campaigns.js';

// Filter campaigns based on search term
export function filterCampaigns(term) {
    if (!term) {
        return currentCampaigns;
    }
    const lowerTerm = term.toLowerCase();
    return currentCampaigns.filter(campaign => {
        const campaignName = `Kampagne ${campaign.index}`.toLowerCase();
        return campaignName.includes(lowerTerm);
    });
}

// Handle search input
export function handleSearch() {
    const searchInput = document.getElementById('campaignSearch');
    const clearBtn = document.getElementById('clearSearchBtn');

    const searchTerm = searchInput.value.trim();
    setSearchTerm(searchTerm);
    setSearchActive(searchTerm.length > 0);

    // Show/hide clear button
    clearBtn.style.display = searchTerm.length > 0 ? 'flex' : 'none';

    // Filter and render campaigns
    const filteredCampaigns = filterCampaigns(searchTerm);
    renderCampaigns(filteredCampaigns, searchTerm);
}

// Clear search
export function clearSearch() {
    const searchInput = document.getElementById('campaignSearch');
    const clearBtn = document.getElementById('clearSearchBtn');

    searchInput.value = '';
    setSearchTerm('');
    setSearchActive(false);
    clearBtn.style.display = 'none';

    // Restore original view
    renderCampaigns(currentCampaigns, '');
    searchInput.focus();
}

// Handle Enter key
export function handleSearchKeydown(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        const searchInput = document.getElementById('campaignSearch');
        searchInput.blur(); // Remove focus to "fixate" the search
    }
}
