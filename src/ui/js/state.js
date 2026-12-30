export const state = {
    verified: false,
    user: null,
    activeAccountId: "",
    uiConfig: {
        theme_list: [
            { name: "浅色模式", type: 0, active: true },
            { name: "深色模式", type: 1, active: false }
        ],
        bduss_list: []
    },
    pendingSwitchAccount: null,
    switchingAccount: false,
    selectedFid: null,
    selectedFname: "",
    selectedRoomId: null,
    selectedRoomName: "",
    selectedRoomForumName: "",
    selectedRoomGroupName: "",
    joinedRoomIds: new Set(),
    mode: "follows",
    messages: [],
    oldestMsgId: null,
    latestMsgId: 0,
    newMsgCount: 0,
    loadingHistory: false,
    noMoreHistory: false,
    autoRefreshEnabled: true,
    pollingInFlight: false,
    sendingMsg: false,
    withdrawingMsg: false,
    pendingWithdrawMsg: null,
    stagedImage: null,
    lightboxScale: 1,
    lightboxOffsetX: 0,
    lightboxOffsetY: 0,
    lightboxUrl: "",
    refreshTimer: null
};

export function resetAccountSessionState() {
    if (state.refreshTimer) {
        clearInterval(state.refreshTimer);
        state.refreshTimer = null;
    }
    state.selectedFid = null;
    state.selectedFname = "";
    state.selectedRoomId = null;
    state.selectedRoomName = "";
    state.selectedRoomForumName = "";
    state.selectedRoomGroupName = "";
    state.joinedRoomIds = new Set();
    state.mode = "follows";
    state.messages = [];
    state.oldestMsgId = null;
    state.latestMsgId = 0;
    state.newMsgCount = 0;
    state.loadingHistory = false;
    state.noMoreHistory = false;
    state.pollingInFlight = false;
    state.sendingMsg = false;
    state.withdrawingMsg = false;
    state.pendingWithdrawMsg = null;
    state.stagedImage = null;
}