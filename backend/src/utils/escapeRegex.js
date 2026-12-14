// ইউজারের সার্চ টেক্সটকে নিরাপদ regex-এ রূপান্তর (regex injection / ReDoS ঠেকাতে)
module.exports = (value = "") => String(value).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
