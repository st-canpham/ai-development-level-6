import axios, { AxiosError, AxiosInstance, AxiosResponse } from 'axios';
import { environment } from '@config/environment';

// Ported from the team boilerplate. Auth header and refresh-token handling
// are added together with the auth feature.
export class ApiService {
  axiosInstance: AxiosInstance;

  constructor() {
    this.axiosInstance = axios.create({
      baseURL: environment.apiBaseUrl,
      headers: { 'Content-Type': 'application/json' },
    });
    this._setInterceptors();
  }

  createURL(uri: (string | object)[]) {
    if (typeof uri[uri.length - 1] !== 'string') {
      const paramsUrl = uri.pop() as Record<string, string>;
      let url = uri.join('/');
      Object.keys(paramsUrl).forEach((key) => {
        url = url.replace(`:${key}`, paramsUrl[key]);
      });
      return url;
    }
    return uri.join('/');
  }

  async get<T>(uri: (string | object)[], params = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.get<T>(this.createURL(uri), {
      params,
      ...moreConfigs,
    });
    return response.data;
  }

  async post<T>(uri: (string | object)[], data = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.post<T>(
      this.createURL(uri),
      data,
      moreConfigs,
    );
    return response.data;
  }

  async put<T>(uri: (string | object)[], data = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.put<T>(
      this.createURL(uri),
      data,
      moreConfigs,
    );
    return response.data;
  }

  async delete<T>(uri: (string | object)[], moreConfigs = {}) {
    const response = await this.axiosInstance.delete<T>(
      this.createURL(uri),
      moreConfigs,
    );
    return response.data;
  }

  private _setInterceptors() {
    this.axiosInstance.interceptors.response.use(
      (response: AxiosResponse) => response,
      (error: AxiosError) => Promise.reject(error),
    );
  }
}
