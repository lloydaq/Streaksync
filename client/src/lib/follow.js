// Follow and unfollow someone by login. Both resolve to { following, followerCount }.
import { api } from './api.js';

const path = (login) => `/api/me/following/${encodeURIComponent(login)}`;
export const followUser = (login) => api(path(login), { method: 'PUT' });
export const unfollowUser = (login) => api(path(login), { method: 'DELETE' });
