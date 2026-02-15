// KudiPal - API Service
// Handles all communication with backend

// API Configuration - Change this URL when deploying
// For local development: 'http://localhost:5000/api/v1'
// For production: 'https://kudipal-api.onrender.com/api/v1'
const API_BASE_URL = window.KUDIPAL_API_URL || 'http://localhost:5000/api/v1';

// User preferences (loaded from API, cached in memory)
let userPreferences = {
  theme: 'dark',
  currency: 'GHS',
  profile_picture: null,
  low_data_mode: false,
  last_visited_page: 'pages/dashboard.html',
  notification_preferences: {
    email: true,
    push: true,
    budget_alerts: true,
    goal_reminders: true,
    bill_reminders: true
  }
};

// Cache configuration for low data mode
const CACHE_CONFIG = {
  expenses: { key: 'kudipal_cache_expenses', ttl: 5 * 60 * 1000 }, // 5 minutes
  goals: { key: 'kudipal_cache_goals', ttl: 10 * 60 * 1000 }, // 10 minutes
  budget: { key: 'kudipal_cache_budget', ttl: 5 * 60 * 1000 },
  income: { key: 'kudipal_cache_income', ttl: 10 * 60 * 1000 },
  profile: { key: 'kudipal_cache_profile', ttl: 30 * 60 * 1000 }, // 30 minutes
  summary: { key: 'kudipal_cache_summary', ttl: 5 * 60 * 1000 }
};

// Check if low data mode is enabled (from user preferences)
function isLowDataMode() {
  return userPreferences.low_data_mode;
}

// Get user preference
function getUserPreference(key) {
  return userPreferences[key];
}

// Update user preference locally and sync to server
async function setUserPreference(key, value) {
  userPreferences[key] = value;
  
  // Sync to server if authenticated
  const token = localStorage.getItem('token');
  if (token && api) {
    try {
      await api.updateProfile({ [key]: value });
    } catch (e) {
      console.warn('Failed to sync preference to server:', e);
    }
  }
}

// Get cached data if valid
function getCachedData(cacheKey) {
  if (!isLowDataMode()) return null;
  
  try {
    const cached = localStorage.getItem(cacheKey);
    if (!cached) return null;
    
    const { data, timestamp, ttl } = JSON.parse(cached);
    const isExpired = Date.now() - timestamp > ttl;
    
    if (isExpired) {
      localStorage.removeItem(cacheKey);
      return null;
    }
    
    return data;
  } catch (e) {
    return null;
  }
}

// Save data to cache
function setCachedData(cacheKey, data, ttl) {
  if (!isLowDataMode()) return;
  
  try {
    localStorage.setItem(cacheKey, JSON.stringify({
      data,
      timestamp: Date.now(),
      ttl
    }));
  } catch (e) {
    // Clear old cache if storage is full
    clearOldCache();
  }
}

// Clear old cache entries
function clearOldCache() {
  Object.values(CACHE_CONFIG).forEach(config => {
    try {
      localStorage.removeItem(config.key);
    } catch (e) {}
  });
}

// Check if offline
function isOffline() {
  return !navigator.onLine;
}

// Mock data for demo mode
const MOCK_DATA = {
  user: {
    id: 1,
    name: 'Demo User',
    email: 'demo@kudipal.com',
    phone: '233241234567',
    created_at: '2026-01-01'
  },
  expenses: [
    { id: 1, category: 'Food / Chop Bar', amount: 45.00, description: 'Lunch at Chop Bar', payment_method: 'MTN MoMo', date: '2026-02-13' },
    { id: 2, category: 'Transport (Trotro / Bolt)', amount: 15.00, description: 'Trotro to work', payment_method: 'Cash', date: '2026-02-12' },
    { id: 3, category: 'Data / Airtime', amount: 50.00, description: 'MTN data bundle', payment_method: 'MTN MoMo', date: '2026-02-11' },
    { id: 4, category: 'Entertainment', amount: 80.00, description: 'Movie night', payment_method: 'Cash', date: '2026-02-10' },
    { id: 5, category: 'Shopping', amount: 120.00, description: 'New shirt', payment_method: 'Bank Transfer', date: '2026-02-09' }
  ],
  goals: [
    { id: 1, title: 'New Laptop', target_amount: 5000.00, current_amount: 2500.00, deadline: '2026-06-30', status: 'in_progress' },
    { id: 2, title: 'Emergency Fund', target_amount: 2000.00, current_amount: 1800.00, deadline: '2026-03-31', status: 'in_progress' },
    { id: 3, title: 'Weekend Trip', target_amount: 500.00, current_amount: 500.00, deadline: '2026-02-28', status: 'completed' }
  ],
  budget: {
    id: 1,
    total_budget: 1500.00,
    spent: 310.00,
    remaining: 1190.00,
    month: '2026-02',
    categories: [
      { category: 'Food / Chop Bar', budget: 400, spent: 45 },
      { category: 'Transport (Trotro / Bolt)', budget: 200, spent: 15 },
      { category: 'Data / Airtime', budget: 100, spent: 50 }
    ]
  },
  income: [
    { id: 1, source: 'Salary', amount: 3500.00, date: '2026-02-01' },
    { id: 2, source: 'Hustle', amount: 500.00, date: '2026-02-05' }
  ],
  badges: [
    { id: 1, name: 'Budget Boss', earned_at: '2026-02-01' },
    { id: 2, name: 'Consistency Champ', earned_at: '2026-02-10' }
  ],
  streak: { current_streak: 7, longest_streak: 14 },
  xp: { total_xp: 1250, level: 5 }
};

class APIService {
  constructor() {
    this.token = localStorage.getItem('token');
    this.preferencesLoaded = false;
  }

  // Load user preferences from profile
  async loadUserPreferences() {
    if (this.preferencesLoaded || !this.token) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/auth/profile`, {
        headers: this.getHeaders()
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.data) {
          const profile = data.data;
          // Update preferences from profile
          userPreferences.theme = profile.theme || 'dark';
          userPreferences.currency = profile.currency || 'GHS';
          userPreferences.profile_picture = profile.profile_picture;
          userPreferences.low_data_mode = profile.low_data_mode || false;
          userPreferences.last_visited_page = profile.last_visited_page || 'pages/dashboard.html';
          userPreferences.notification_preferences = profile.notification_preferences || userPreferences.notification_preferences;
          
          this.preferencesLoaded = true;
          
          // Apply theme immediately
          if (typeof initThemeFromPreferences === 'function') {
            initThemeFromPreferences();
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load user preferences:', e);
    }
  }

  // Get authorization headers
  getHeaders(includeAuth = true) {
    const headers = {
      'Content-Type': 'application/json'
    };

    if (includeAuth && this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  // Handle API response
  async handleResponse(response) {
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.message || 'API request failed');
    }

    return data;
  }

  // Set token
  setToken(token) {
    this.token = token;
    localStorage.setItem('token', token);
  }

  // Clear token
  clearToken() {
    this.token = null;
    localStorage.removeItem('token');
  }

  // AUTH ENDPOINTS

  async register(userData) {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: this.getHeaders(false),
      body: JSON.stringify(userData)
    });

    const data = await this.handleResponse(response);
    if (data.data.token) {
      this.setToken(data.data.token);
    }
    return data;
  }

  async login(credentials) {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: this.getHeaders(false),
      body: JSON.stringify(credentials)
    });

    const data = await this.handleResponse(response);
    if (data.data.token) {
      this.setToken(data.data.token);
      // Load user preferences after login
      await this.loadUserPreferences();
    }
    return data;
  }

  async getProfile() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.user };
    }
    const response = await fetch(`${API_BASE_URL}/auth/profile`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    
    // Sync preferences from profile
    if (result.success && result.data) {
      const profile = result.data;
      userPreferences.theme = profile.theme || 'dark';
      userPreferences.currency = profile.currency || 'GHS';
      userPreferences.profile_picture = profile.profile_picture;
      userPreferences.low_data_mode = profile.low_data_mode || false;
      userPreferences.last_visited_page = profile.last_visited_page || 'pages/dashboard.html';
      userPreferences.notification_preferences = profile.notification_preferences || userPreferences.notification_preferences;
      this.preferencesLoaded = true;
    }
    
    return result;
  }

  async updateProfile(profileData) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      MOCK_DATA.user = { ...MOCK_DATA.user, ...profileData };
      return { success: true, data: MOCK_DATA.user };
    }
    const response = await fetch(`${API_BASE_URL}/auth/profile`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(profileData)
    });

    return await this.handleResponse(response);
  }

  async changePassword({ currentPassword, newPassword }) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      // Simulate password change in demo mode
      return { success: true, message: 'Password changed successfully' };
    }
    const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify({ currentPassword, newPassword })
    });

    return await this.handleResponse(response);
  }

  logout() {
    this.clearToken();
    this.preferencesLoaded = false;
    // Reset preferences to defaults
    userPreferences = {
      theme: 'dark',
      currency: 'GHS',
      profile_picture: null,
      low_data_mode: false,
      last_visited_page: 'pages/dashboard.html',
      notification_preferences: {
        email: true,
        push: true,
        budget_alerts: true,
        goal_reminders: true,
        bill_reminders: true
      }
    };
    // Clear any cached data
    clearOldCache();
    window.location.href = '../splash.html';
  }

  // EXPENSE ENDPOINTS

  async createExpense(expenseData) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      const newExpense = { id: Date.now(), ...expenseData, date: new Date().toISOString().split('T')[0] };
      MOCK_DATA.expenses.unshift(newExpense);
      return { success: true, data: newExpense };
    }
    const response = await fetch(`${API_BASE_URL}/expenses`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(expenseData)
    });

    return await this.handleResponse(response);
  }

  async getExpenses(filters = {}) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.expenses };
    }
    
    // Check cache in low data mode
    const cacheKey = CACHE_CONFIG.expenses.key;
    const cached = getCachedData(cacheKey);
    if (cached && Object.keys(filters).length === 0) {
      return cached;
    }
    
    // Return cached data if offline
    if (isOffline() && cached) {
      return cached;
    }
    
    const params = new URLSearchParams(filters);
    const response = await fetch(`${API_BASE_URL}/expenses?${params}`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    
    // Cache result
    if (Object.keys(filters).length === 0) {
      setCachedData(cacheKey, result, CACHE_CONFIG.expenses.ttl);
    }
    
    return result;
  }

  async getExpenseSummary(period = 'month') {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      const total = MOCK_DATA.expenses.reduce((sum, e) => sum + e.amount, 0);
      return { success: true, data: { total, count: MOCK_DATA.expenses.length } };
    }
    
    // Check cache in low data mode
    const cacheKey = CACHE_CONFIG.summary.key + '_' + period;
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    
    if (isOffline() && cached) return cached;
    
    const response = await fetch(`${API_BASE_URL}/expenses/summary?period=${period}`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    setCachedData(cacheKey, result, CACHE_CONFIG.summary.ttl);
    return result;
  }

  async updateExpense(id, expenseData) {
    const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(expenseData)
    });

    return await this.handleResponse(response);
  }

  async deleteExpense(id) {
    const response = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  // INCOME ENDPOINTS

  async createIncome(incomeData) {
    const response = await fetch(`${API_BASE_URL}/income`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(incomeData)
    });

    return await this.handleResponse(response);
  }

  async getIncome(filters = {}) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.income };
    }
    
    // Check cache in low data mode
    const cacheKey = CACHE_CONFIG.income.key;
    const cached = getCachedData(cacheKey);
    if (cached && Object.keys(filters).length === 0) return cached;
    if (isOffline() && cached) return cached;
    
    const params = new URLSearchParams(filters);
    const response = await fetch(`${API_BASE_URL}/income?${params}`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    if (Object.keys(filters).length === 0) {
      setCachedData(cacheKey, result, CACHE_CONFIG.income.ttl);
    }
    return result;
  }

  // BUDGET ENDPOINTS

  async createBudget(budgetData) {
    const response = await fetch(`${API_BASE_URL}/budget`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(budgetData)
    });

    return await this.handleResponse(response);
  }

  async getActiveBudget() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.budget };
    }
    
    // Check cache in low data mode
    const cacheKey = CACHE_CONFIG.budget.key;
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    if (isOffline() && cached) return cached;
    
    const response = await fetch(`${API_BASE_URL}/budget/active`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    setCachedData(cacheKey, result, CACHE_CONFIG.budget.ttl);
    return result;
  }

  // GOALS ENDPOINTS

  async createGoal(goalData) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      const newGoal = { id: Date.now(), ...goalData, current_amount: 0, status: 'in_progress' };
      MOCK_DATA.goals.unshift(newGoal);
      return { success: true, data: newGoal };
    }
    const response = await fetch(`${API_BASE_URL}/goals`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(goalData)
    });

    return await this.handleResponse(response);
  }

  async getGoals() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.goals };
    }
    
    // Check cache in low data mode
    const cacheKey = CACHE_CONFIG.goals.key;
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
    if (isOffline() && cached) return cached;
    
    const response = await fetch(`${API_BASE_URL}/goals`, {
      headers: this.getHeaders()
    });

    const result = await this.handleResponse(response);
    setCachedData(cacheKey, result, CACHE_CONFIG.goals.ttl);
    return result;
  }

  async updateGoal(id, goalData) {
    const response = await fetch(`${API_BASE_URL}/goals/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(goalData)
    });

    return await this.handleResponse(response);
  }

  // REPORTS ENDPOINTS

  async getMonthlyReport(month = null) {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      const total = MOCK_DATA.expenses.reduce((sum, e) => sum + e.amount, 0);
      const income = MOCK_DATA.income.reduce((sum, i) => sum + i.amount, 0);
      return { success: true, data: { total_expenses: total, total_income: income, net_savings: income - total } };
    }
    const url = month 
      ? `${API_BASE_URL}/reports/monthly?month=${month}`
      : `${API_BASE_URL}/reports/monthly`;
    
    const response = await fetch(url, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  async getFinancialHealthScore() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: { score: 75, rating: 'Good', tips: ['Keep tracking your expenses!'] } };
    }
    const response = await fetch(`${API_BASE_URL}/reports/health-score`, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  async getSpendingTrends() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: { trends: [{ month: 'Jan', amount: 450 }, { month: 'Feb', amount: 310 }] } };
    }
    const response = await fetch(`${API_BASE_URL}/reports/trends`, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  // GAMIFICATION ENDPOINTS

  async getBadges() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.badges };
    }
    const response = await fetch(`${API_BASE_URL}/gamification/badges`, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  async getStreak() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.streak };
    }
    const response = await fetch(`${API_BASE_URL}/gamification/streak`, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  async getXP() {
    if (typeof DEMO_MODE !== 'undefined' && DEMO_MODE) {
      return { success: true, data: MOCK_DATA.xp };
    }
    const response = await fetch(`${API_BASE_URL}/gamification/xp`, {
      headers: this.getHeaders()
    });

    return await this.handleResponse(response);
  }

  // Generic HTTP methods for flexible API calls
  async get(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: this.getHeaders()
    });
    return await this.handleResponse(response);
  }

  async post(endpoint, data = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data)
    });
    return await this.handleResponse(response);
  }

  async put(endpoint, data = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(data)
    });
    return await this.handleResponse(response);
  }

  async delete(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers: this.getHeaders()
    });
    return await this.handleResponse(response);
  }
}

// Create global API instance
const api = new APIService();
