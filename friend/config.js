// ===== 旅遊小幫手（朋友版）設定檔 =====
window.TRAVEL_CONFIG = {
  // 分帳小幫手（提供 App 的人的分帳雲端；朋友只看得到自己參加的活動）。分帳畫面直接放在旅遊小幫手裡（SPLIT_EMBED）
  SPLIT_API_URL: 'https://script.google.com/macros/s/AKfycbxsLjV708obtsncPJh3JHJzu8BdQ-xSefzeScWhGs4eFbeRbp4e5ZvsAJmVZRZRWlCB8w/exec',
  SPLIT_APP_URL: '/Sharing-Plan/',
  SPLIT_EMBED: true,
  // 每個人的雲端在 App 右上角「設定」→「雲端同步」自己填，這裡留空。
  CLOUD_API_URL: '',
  // 朋友共用雲端（FriendCloud.gs 部署後的 /exec 網址）：按「開啟雲端」就用這個，資料在手機上加密
  FRIEND_CLOUD_URL: 'https://script.google.com/macros/s/AKfycbzCummSNfFHrvMlRa0Jb9LjHkl-E1RqVPJynxdIbpKIth-czED8sds42sdiIVfNX_4L/exec'
};
