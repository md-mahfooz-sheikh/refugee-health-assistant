class ApiService {
  constructor() {
    this.baseURL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';
    this.timeout = 10000; // 10 seconds
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      timeout: this.timeout,
      ...options
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);
      
      const response = await fetch(url, {
        ...config,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
      
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Request timeout');
      }
      throw error;
    }
  }

  async submitTriage(triageData) {
    return this.request('/triage', {
      method: 'POST',
      body: JSON.stringify(triageData)
    });
  }

  async getNearbyServices(lat, lng, radius = 10, type = null) {
    const params = new URLSearchParams({
      lat: lat.toString(),
      lng: lng.toString(),
      radius: radius.toString()
    });

    if (type) {
      params.append('type', type);
    }

    return this.request(`/services/nearby?${params}`);
  }

  async uploadImage(imageData, onProgress = null) {
    const formData = new FormData();
    formData.append('image', imageData.file);
    formData.append('thumbnail', imageData.thumbnail);

    return this.request('/upload/image', {
      method: 'POST',
      headers: {}, // Let browser set content-type for FormData
      body: formData
    });
  }

  async sendSMS(phoneNumber, message) {
    return this.request('/sms/send', {
      method: 'POST',
      body: JSON.stringify({
        to: phoneNumber,
        message: message
      })
    });
  }

  // Clinician API methods
  async clinicianLogin(email, password) {
    return this.request('/clinician/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  }

  async getCases(status = 'pending', token) {
    return this.request(`/clinician/cases?status=${status}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  }

  async updateCase(caseId, updates, token) {
    return this.request(`/clinician/cases/${caseId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(updates)
    });
  }
}

export default ApiService;
