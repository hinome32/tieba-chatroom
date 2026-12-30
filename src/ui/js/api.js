export async function requestApi(url, options = {}) {
    const resp = await fetch(url, {
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
    }

    const json = await resp.json();
    if (json && typeof json === "object" && "code" in json) {
        if (json.code !== 200 && json.code !== 0) {
            throw new Error(json.message || json.msg || `接口返回错误 (code=${json.code})`);
        }
        return json.data;
    }
    return json;
}

export const api = {
    autoLogin() {
        return requestApi("/api/auto_login");
    },
    setBduss(bduss) {
        return requestApi("/api/set_bduss", {
            method: "POST",
            body: JSON.stringify({ bduss })
        });
    },
    removeBduss(bduss) {
        return requestApi("/api/remove_bduss", {
            method: "POST",
            body: JSON.stringify({ bduss })
        });
    },
    getFollowForums() {
        return requestApi("/api/follow_forums");
    },
    searchForums(word) {
        return requestApi(`/api/search_forums?word=${encodeURIComponent(word)}`);
    },
    getChatroomList(fid) {
        return requestApi(`/api/chatroom_list?fid=${encodeURIComponent(fid)}`);
    },
    getChatroomDetail(chatroomId) {
        return requestApi(`/api/chatroom_detail?chatroom_id=${encodeURIComponent(chatroomId)}`);
    },
    joinChatroom(chatroomId) {
        return requestApi(`/api/join_chatroom?chatroom_id=${encodeURIComponent(chatroomId)}`, {
            method: "POST"
        });
    },
    getChatroomMsgs(params) {
        return requestApi(`/api/chatroom_msgs?${params.toString()}`);
    },
    uploadChatroomImage(payload) {
        return requestApi("/api/upload_chatroom_image", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    },
    sendChatroomMsg(payload) {
        return requestApi("/api/send_chatroom_msg", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    },
    withdrawChatroomMsg(payload) {
        return requestApi("/api/withdraw_chatroom_msg", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    },
    getSelfInfo() {
        return requestApi("/api/get_self_info");
    },
    getUiConfig() {
        return requestApi("/api/get_ui_config");
    },
    setUiConfig(uiConfig) {
        return requestApi("/api/set_ui_config", {
            method: "POST",
            body: JSON.stringify(uiConfig)
        });
    },
};