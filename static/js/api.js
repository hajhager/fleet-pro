const API = {
    async _request(url, options = {}) {
        try {
            const res = await fetch(url, {
                headers: { 'Content-Type': 'application/json' },
                ...options
            });
            if (res.status === 401 || res.status === 403) {
                location.href = '/login';
                return null;
            }
            return await res.json();
        } catch {
            Toast.show('خطأ في الاتصال بالخادم', 'err');
            return null;
        }
    },

    get(url)          { return this._request(url); },
    post(url, data)   { return this._request(url, { method: 'POST',   body: JSON.stringify(data) }); },
    put(url, data)    { return this._request(url, { method: 'PUT',    body: JSON.stringify(data) }); },
    delete(url)       { return this._request(url, { method: 'DELETE' }); },
};


const Auth = {
    async logout() {
        await API.post('/api/logout', {});
        location.href = '/login';
    }
};
