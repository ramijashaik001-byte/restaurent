import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

class ApiService {
  private client: AxiosInstance;
  private refreshTokenPromise: Promise<string> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        const token = localStorage.getItem('accessToken');
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const newToken = await this.refreshAccessToken();
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            return this.client(originalRequest);
          } catch (refreshError) {
            this.clearAuth();
            window.location.href = '/login';
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  private async refreshAccessToken(): Promise<string> {
    if (this.refreshTokenPromise) {
      return this.refreshTokenPromise;
    }

    this.refreshTokenPromise = (async () => {
      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        throw new Error('No refresh token');
      }

      const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
        refreshToken,
      });

      const { accessToken, refreshToken: newRefreshToken } = response.data.data.tokens;
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', newRefreshToken);

      return accessToken;
    })();

    try {
      return await this.refreshTokenPromise;
    } finally {
      this.refreshTokenPromise = null;
    }
  }

  private clearAuth(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
  }

  setAuth(tokens: { accessToken: string; refreshToken: string }, user: any): void {
    localStorage.setItem('accessToken', tokens.accessToken);
    localStorage.setItem('refreshToken', tokens.refreshToken);
    localStorage.setItem('user', JSON.stringify(user));
  }

  getAuth(): { accessToken: string | null; refreshToken: string | null; user: any } {
    return {
      accessToken: localStorage.getItem('accessToken'),
      refreshToken: localStorage.getItem('refreshToken'),
      user: JSON.parse(localStorage.getItem('user') || 'null'),
    };
  }

  isAuthenticated(): boolean {
    return !!localStorage.getItem('accessToken');
  }

  logout(): void {
    this.clearAuth();
  }

  async get<T>(url: string, params?: any): Promise<T> {
    const response = await this.client.get<T>(url, { params });
    return response.data;
  }

  async post<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.post<T>(url, data);
    return response.data;
  }

  async patch<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.patch<T>(url, data);
    return response.data;
  }

  async put<T>(url: string, data?: any): Promise<T> {
    const response = await this.client.put<T>(url, data);
    return response.data;
  }

  async delete<T>(url: string): Promise<T> {
    const response = await this.client.delete<T>(url);
    return response.data;
  }

  async upload<T>(url: string, file: File, onProgress?: (progress: number) => void): Promise<T> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await this.client.post<T>(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        }
      },
    });
    return response.data;
  }
}

export const api = new ApiService();

export const authApi = {
  login: (email: string, password: string, rememberMe?: boolean) =>
    api.post('/auth/login', { email, password, rememberMe }),

  register: (data: any) => api.post('/auth/register', data),

  refresh: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),

  logout: () => api.post('/auth/logout'),

  logoutAll: () => api.post('/auth/logout-all'),

  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string, confirmPassword: string) =>
    api.post('/auth/reset-password', { token, password, confirmPassword }),

  verifyEmail: (token: string) => api.post('/auth/verify-email', { token }),

  resendVerification: (email: string) => api.post('/auth/resend-verification', { email }),

  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) =>
    api.post('/auth/change-password', { currentPassword, newPassword, confirmPassword }),

  me: () => api.get('/auth/me'),

  setupMfa: (enable: boolean) => api.post('/auth/mfa/setup', { enable }),

  verifyMfa: (token: string) => api.post('/auth/mfa/verify', { token }),

  getSessions: () => api.get('/auth/sessions'),

  revokeSession: (sessionId: string) => api.delete(`/auth/sessions/${sessionId}`),
};

export const userApi = {
  list: (params?: any) => api.get('/users', params),

  get: (id: string) => api.get(`/users/${id}`),

  create: (data: any) => api.post('/users', data),

  update: (id: string, data: any) => api.patch(`/users/${id}`, data),

  updateRole: (id: string, role: string) => api.patch(`/users/${id}/role`, { role }),

  updateStatus: (id: string, status: string) => api.patch(`/users/${id}/status`, { status }),

  delete: (id: string) => api.delete(`/users/${id}`),

  getAuditLogs: (id: string, params?: any) => api.get(`/users/${id}/audit-logs`, params),

  getStats: () => api.get('/users/stats/overview'),
};

export const patientApi = {
  list: (params?: any) => api.get('/patients', params),

  search: (q: string, limit?: number) => api.get('/patients/search', { q, limit }),

  get: (id: string) => api.get(`/patients/${id}`),

  create: (data: any) => api.post('/patients', data),

  update: (id: string, data: any) => api.patch(`/patients/${id}`, data),

  delete: (id: string) => api.delete(`/patients/${id}`),

  addAllergy: (id: string, data: any) => api.post(`/patients/${id}/allergies`, data),

  removeAllergy: (id: string, allergyId: string) => api.delete(`/patients/${id}/allergies/${allergyId}`),

  addImmunization: (id: string, data: any) => api.post(`/patients/${id}/immunizations`, data),

  addFamilyMember: (id: string, data: any) => api.post(`/patients/${id}/family-members`, data),

  getTimeline: (id: string, params?: any) => api.get(`/patients/${id}/timeline`, params),

  getStats: () => api.get('/patients/stats/overview'),
};

export const appointmentApi = {
  list: (params?: any) => api.get('/appointments', params),

  get: (id: string) => api.get(`/appointments/${id}`),

  create: (data: any) => api.post('/appointments', data),

  update: (id: string, data: any) => api.patch(`/appointments/${id}`, data),

  cancel: (id: string, reason: string) => api.patch(`/appointments/${id}/cancel`, { reason }),

  checkIn: (id: string) => api.post(`/appointments/${id}/check-in`),

  complete: (id: string) => api.post(`/appointments/${id}/complete`),

  getDoctorSchedule: (doctorId: string, date: string) => api.get(`/appointments/doctor/${doctorId}/schedule`, { date }),
};

export const doctorApi = {
  list: (params?: any) => api.get('/doctors', params),

  get: (id: string) => api.get(`/doctors/${id}`),

  getSchedule: (id: string, params?: any) => api.get(`/doctors/${id}/schedule`, params),

  getAvailability: (id: string, date: string) => api.get(`/doctors/${id}/availability`, { date }),
};

export const admissionApi = {
  list: (params?: any) => api.get('/admissions', params),

  get: (id: string) => api.get(`/admissions/${id}`),

  create: (data: any) => api.post('/admissions', data),

  update: (id: string, data: any) => api.patch(`/admissions/${id}`, data),

  discharge: (id: string, data: any) => api.post(`/admissions/${id}/discharge`, data),

  getBedAvailability: () => api.get('/admissions/beds/availability'),
};

export const prescriptionApi = {
  list: (params?: any) => api.get('/prescriptions', params),

  get: (id: string) => api.get(`/prescriptions/${id}`),

  create: (data: any) => api.post('/prescriptions', data),

  update: (id: string, data: any) => api.patch(`/prescriptions/${id}`, data),

  dispense: (id: string, data: any) => api.post(`/prescriptions/${id}/dispense`, data),
};

export const pharmacyApi = {
  getMedications: (params?: any) => api.get('/pharmacy/medications', params),

  getInventory: (params?: any) => api.get('/pharmacy/inventory', params),

  dispense: (data: any) => api.post('/pharmacy/dispense', data),

  getDispensingLogs: (params?: any) => api.get('/pharmacy/dispensing-logs', params),
};

export const labApi = {
  getTests: (params?: any) => api.get('/laboratory/tests', params),

  createOrder: (data: any) => api.post('/laboratory/orders', data),

  getOrders: (params?: any) => api.get('/laboratory/orders', params),

  getOrder: (id: string) => api.get(`/laboratory/orders/${id}`),

  updateOrder: (id: string, data: any) => api.patch(`/laboratory/orders/${id}`, data),

  createResult: (orderId: string, data: any) => api.post(`/laboratory/orders/${orderId}/results`, data),

  getResults: (params?: any) => api.get('/laboratory/results', params),
};

export const imagingApi = {
  getModalities: (params?: any) => api.get('/imaging/modalities', params),

  createOrder: (data: any) => api.post('/imaging/orders', data),

  getOrders: (params?: any) => api.get('/imaging/orders', params),

  getOrder: (id: string) => api.get(`/imaging/orders/${id}`),

  updateOrder: (id: string, data: any) => api.patch(`/imaging/orders/${id}`, data),

  createResult: (orderId: string, data: any) => api.post(`/imaging/orders/${orderId}/results`, data),
};

export const billingApi = {
  list: (params?: any) => api.get('/billing', params),

  get: (id: string) => api.get(`/billing/${id}`),

  create: (data: any) => api.post('/billing', data),

  update: (id: string, data: any) => api.patch(`/billing/${id}`, data),

  getPayments: (billId: string) => api.get(`/billing/${billId}/payments`),

  createPayment: (billId: string, data: any) => api.post(`/billing/${billId}/payments`, data),

  getStats: () => api.get('/billing/stats/overview'),
};

export const inventoryApi = {
  getItems: (params?: any) => api.get('/inventory/items', params),

  getItem: (id: string) => api.get(`/inventory/items/${id}`),

  createItem: (data: any) => api.post('/inventory/items', data),

  updateItem: (id: string, data: any) => api.patch(`/inventory/items/${id}`, data),

  getStockMovements: (params?: any) => api.get('/inventory/stock-movements', params),

  createStockMovement: (data: any) => api.post('/inventory/stock-movements', data),

  getPurchaseOrders: (params?: any) => api.get('/inventory/purchase-orders', params),

  createPurchaseOrder: (data: any) => api.post('/inventory/purchase-orders', data),

  getVendors: (params?: any) => api.get('/inventory/vendors', params),

  createVendor: (data: any) => api.post('/inventory/vendors', data),

  getStats: () => api.get('/inventory/stats/overview'),
};

export const notificationApi = {
  list: (params?: any) => api.get('/notifications', params),

  markAsRead: (id: string) => api.patch(`/notifications/${id}/read`),

  markAllAsRead: () => api.post('/notifications/read-all'),

  delete: (id: string) => api.delete(`/notifications/${id}`),

  getUnreadCount: () => api.get('/notifications/unread-count'),
};

export const reportApi = {
  getDashboardStats: () => api.get('/reports/dashboard'),

  getAppointmentReport: (params?: any) => api.get('/reports/appointments', params),

  getRevenueReport: (params?: any) => api.get('/reports/revenue', params),

  getPatientReport: (params?: any) => api.get('/reports/patients', params),

  getInventoryReport: (params?: any) => api.get('/reports/inventory', params),

  exportReport: (type: string, params?: any) => api.post(`/reports/export/${type}`, params),
};

export const wardApi = {
  list: (params?: any) => api.get('/wards', params),

  get: (id: string) => api.get(`/wards/${id}`),

  create: (data: any) => api.post('/wards', data),

  update: (id: string, data: any) => api.patch(`/wards/${id}`, data),

  delete: (id: string) => api.delete(`/wards/${id}`),

  getBeds: (wardId: string) => api.get(`/wards/${wardId}/beds`),

  createBed: (wardId: string, data: any) => api.post(`/wards/${wardId}/beds`, data),

  bulkCreateBeds: (wardId: string, data: any) => api.post(`/wards/${wardId}/beds/bulk`, data),

  updateBed: (wardId: string, bedId: string, data: any) => api.patch(`/wards/${wardId}/beds/${bedId}`, data),

  deleteBed: (wardId: string, bedId: string) => api.delete(`/wards/${wardId}/beds/${bedId}`),

  getStats: () => api.get('/wards/stats/overview'),
};

export const surgeryApi = {
  list: (params?: any) => api.get('/surgeries', params),

  getToday: (params?: any) => api.get('/surgeries/today', params),

  getUpcoming: (params?: any) => api.get('/surgeries/upcoming', params),

  get: (id: string) => api.get(`/surgeries/${id}`),

  create: (data: any) => api.post('/surgeries', data),

  update: (id: string, data: any) => api.patch(`/surgeries/${id}`, data),

  start: (id: string, data?: any) => api.post(`/surgeries/${id}/start`, data),

  complete: (id: string, data: any) => api.post(`/surgeries/${id}/complete`, data),

  cancel: (id: string, reason: string) => api.patch(`/surgeries/${id}/cancel`, { reason }),

  getStats: () => api.get('/surgeries/stats/overview'),
};

export const clinicalNotesApi = {
  list: (params?: any) => api.get('/clinical-notes', params),

  getByPatient: (patientId: string, params?: any) => api.get(`/clinical-notes/patient/${patientId}`, params),

  get: (id: string) => api.get(`/clinical-notes/${id}`),

  create: (data: any) => api.post('/clinical-notes', data),

  update: (id: string, data: any) => api.patch(`/clinical-notes/${id}`, data),

  delete: (id: string) => api.delete(`/clinical-notes/${id}`),

  getStats: () => api.get('/clinical-notes/stats/overview'),
};

export const medicalRecordsApi = {
  list: (params?: any) => api.get('/medical-records', params),

  getByPatient: (patientId: string, params?: any) => api.get(`/medical-records/patient/${patientId}`, params),

  get: (id: string) => api.get(`/medical-records/${id}`),

  create: (data: any) => api.post('/medical-records', data),

  update: (id: string, data: any) => api.patch(`/medical-records/${id}`, data),

  delete: (id: string) => api.delete(`/medical-records/${id}`),

  getStats: () => api.get('/medical-records/stats/overview'),
};

export const immunizationApi = {
  list: (params?: any) => api.get('/immunizations', params),

  getByPatient: (patientId: string, params?: any) => api.get(`/immunizations/patient/${patientId}`, params),

  getDue: (params?: any) => api.get('/immunizations/due', params),

  getOverdue: (params?: any) => api.get('/immunizations/overdue', params),

  get: (id: string) => api.get(`/immunizations/${id}`),

  create: (data: any) => api.post('/immunizations', data),

  update: (id: string, data: any) => api.patch(`/immunizations/${id}`, data),

  delete: (id: string) => api.delete(`/immunizations/${id}`),

  getStats: () => api.get('/immunizations/stats/overview'),
};

export const referralApi = {
  list: (params?: any) => api.get('/referrals', params),

  getByPatient: (patientId: string, params?: any) => api.get(`/referrals/patient/${patientId}`, params),

  get: (id: string) => api.get(`/referrals/${id}`),

  create: (data: any) => api.post('/referrals', data),

  update: (id: string, data: any) => api.patch(`/referrals/${id}`, data),

  accept: (id: string, data?: any) => api.post(`/referrals/${id}/accept`, data),

  reject: (id: string, responseNotes: string) => api.post(`/referrals/${id}/reject`, { responseNotes }),

  complete: (id: string, data?: any) => api.post(`/referrals/${id}/complete`, data),

  getStats: () => api.get('/referrals/stats/overview'),
};

export const telemedicineApi = {
  list: (params?: any) => api.get('/telemedicine', params),

  getToday: (params?: any) => api.get('/telemedicine/today', params),

  getUpcoming: (params?: any) => api.get('/telemedicine/upcoming', params),

  get: (id: string) => api.get(`/telemedicine/${id}`),

  create: (data: any) => api.post('/telemedicine', data),

  update: (id: string, data: any) => api.patch(`/telemedicine/${id}`, data),

  start: (id: string, data?: any) => api.post(`/telemedicine/${id}/start`, data),

  end: (id: string, data?: any) => api.post(`/telemedicine/${id}/end`, data),

  cancel: (id: string, reason: string) => api.post(`/telemedicine/${id}/cancel`, { reason }),

  getStats: () => api.get('/telemedicine/stats/overview'),
};

export const familyHistoryApi = {
  list: (params?: any) => api.get('/family-history', params),

  getByPatient: (patientId: string, params?: any) => api.get(`/family-history/patient/${patientId}`, params),

  get: (id: string) => api.get(`/family-history/${id}`),

  create: (data: any) => api.post('/family-history', data),

  update: (id: string, data: any) => api.patch(`/family-history/${id}`, data),

  delete: (id: string) => api.delete(`/family-history/${id}`),

  getStats: () => api.get('/family-history/stats/overview'),
};

export const healthcareProviderApi = {
  list: (params?: any) => api.get('/healthcare-providers', params),

  search: (q: string, params?: any) => api.get('/healthcare-providers/search', { q, ...params }),

  get: (id: string) => api.get(`/healthcare-providers/${id}`),

  create: (data: any) => api.post('/healthcare-providers', data),

  update: (id: string, data: any) => api.patch(`/healthcare-providers/${id}`, data),

  delete: (id: string) => api.delete(`/healthcare-providers/${id}`),

  getStats: () => api.get('/healthcare-providers/stats/overview'),
};