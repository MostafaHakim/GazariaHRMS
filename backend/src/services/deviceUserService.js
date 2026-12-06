const DeviceCommand = require("../models/DeviceCommand");
const { createZk, safeDisconnect, errorMessage, connectionHint } = require("./deviceSyncService");

// ZKTeco K40/MB460 এ নাম সর্বোচ্চ ২৪ অক্ষর, PIN (userId) সর্বোচ্চ ৯ অক্ষর।
// ডিভাইসে বাংলা নাম দেখায় না, তাই শুধু ASCII রাখা হয়।
const deviceName = (employee) => {
  const ascii = String(employee.name || "").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();
  return (ascii || String(employee.employeeId || "")).slice(0, 24);
};

const validPin = (pin) => /^[A-Za-z0-9]{1,9}$/.test(String(pin || "").trim());

const CMD_USER_WRQ = 8; // user লেখা
const CMD_DELETE_USER = 18;
const CMD_REFRESHDATA = 1013;

// node-zklib এর কিছু ভার্সনে setUser/deleteUser নেই, তাই সরাসরি কমান্ড পাঠাই
const execCmd = (zk, cmd, data) => {
  if (typeof zk.executeCmd === "function") return zk.executeCmd(cmd, data);
  if (zk.zklibTcp && typeof zk.zklibTcp.executeCmd === "function") return zk.zklibTcp.executeCmd(cmd, data);
  throw new Error("এই node-zklib ভার্সনে ডিভাইস কমান্ড পাঠানোর সুবিধা নেই");
};

// 72-বাইট user record: uid(2) role(1) password(8) name(24) card(4) pad(1) group(7) pad(1) userId(24)
const buildUserRecord = ({ uid, role, password, name, cardno, pin }) => {
  const buf = Buffer.alloc(72);
  buf.writeUInt16LE(uid, 0);
  buf.writeUInt8(Number(role) || 0, 2);
  buf.write(String(password || "").slice(0, 8), 3, 8, "ascii");
  buf.write(String(name || "").slice(0, 24), 11, 24, "ascii");
  buf.writeUInt32LE(Number(cardno) || 0, 35);
  buf.write(String(pin), 48, 24, "ascii");
  return buf;
};

const setUserRaw = async (zk, rec) => {
  await execCmd(zk, CMD_USER_WRQ, buildUserRecord(rec));
  try { await execCmd(zk, CMD_REFRESHDATA, Buffer.alloc(0)); } catch (_) { /* optional */ }
};

const withPullDevice = async (device, fn) => {
  if (!device.ip) throw new Error("এই ডিভাইসের IP Address দেওয়া নেই");
  const zk = createZk(device);
  try {
    await zk.createSocket();
    return await fn(zk);
  } finally {
    await safeDisconnect(zk, device.name);
  }
};

const readUsers = async (zk) => {
  const res = await zk.getUsers();
  return Array.isArray(res?.data) ? res.data : [];
};

// ডিভাইসে ইউজার নেই → যোগ হবে; আছে → নাম আপডেট হবে (পাসওয়ার্ড/কার্ড/রোল আগেরটাই থাকবে)
const upsertPullUser = (device, { pin, name }) =>
  withPullDevice(device, async (zk) => {
    const users = await readUsers(zk);
    const existing = users.find((u) => String(u.userId).trim() === pin);

    let uid;
    if (existing) {
      uid = Number(existing.uid);
    } else {
      const used = new Set(users.map((u) => Number(u.uid)));
      const preferred = /^\d+$/.test(pin) ? Number(pin) : 0;
      if (preferred >= 1 && preferred <= 65535 && !used.has(preferred)) uid = preferred;
      else {
        uid = 1;
        while (used.has(uid)) uid += 1;
      }
    }

    await setUserRaw(zk, {
      uid,
      pin,
      name,
      password: existing?.password ?? "",
      role: existing?.role ?? 0,
      cardno: existing?.cardno ?? 0,
    });

    // সত্যিই লেখা হয়েছে কি না যাচাই
    const after = await readUsers(zk);
    if (!after.some((u) => String(u.userId).trim() === pin)) {
      throw new Error("ডিভাইস কমান্ড নিয়েছে কিন্তু ইউজার দেখা যাচ্ছে না — ডিভাইসে ইউজার সংখ্যা সীমা/PIN যাচাই করুন");
    }
    return { action: existing ? "updated" : "added", uid };
  });

const deletePullUser = (device, { pin }) =>
  withPullDevice(device, async (zk) => {
    const users = await readUsers(zk);
    const existing = users.find((u) => String(u.userId).trim() === pin);
    if (!existing) return { action: "not_found" };

    const uid = Number(existing.uid);
    const buf = Buffer.alloc(2);
    buf.writeUInt16LE(uid, 0);
    await execCmd(zk, CMD_DELETE_USER, buf);
    try { await execCmd(zk, CMD_REFRESHDATA, Buffer.alloc(0)); } catch (_) { /* optional */ }

    const after = await readUsers(zk);
    if (after.some((u) => String(u.userId).trim() === pin)) {
      throw new Error("মোছার কমান্ড পাঠানো হয়েছে কিন্তু ইউজার এখনো ডিভাইসে আছে");
    }
    return { action: "deleted", uid };
  });

const queueAdmsCommand = async (device, { kind, pin, content, employee }) => {
  await DeviceCommand.create({
    company: device.company,
    deviceId: device.deviceId,
    serialNumber: device.serialNumber,
    employee: employee || null,
    kind,
    pin,
    content,
  });
  return { action: "queued" };
};

// একটি ডিভাইসে ইউজার add/update করা। সবসময় { ok, action, message } ফেরত দেয়।
const pushUserToDevice = async (device, employee, pin) => {
  const name = deviceName(employee);
  try {
    if (device.protocol === "ADMS") {
      if (!device.serialNumber) throw new Error("ADMS ডিভাইসের Serial Number নেই");
      const content = `DATA UPDATE USERINFO PIN=${pin}\tName=${name}\tPri=0\tPasswd=\tCard=\tGrp=1\tTZ=0000000000000000`;
      const r = await queueAdmsCommand(device, { kind: "USER_UPSERT", pin, content, employee: employee._id });
      return { ok: true, ...r, message: "কমান্ড সারিতে রাখা হয়েছে — ডিভাইস পরের যোগাযোগে (সাধারণত ১ মিনিটের মধ্যে) গ্রহণ করবে" };
    }
    const r = await upsertPullUser(device, { pin, name });
    return {
      ok: true,
      ...r,
      message: r.action === "added" ? "ডিভাইসে নতুন ইউজার যোগ হয়েছে" : "ডিভাইসে ইউজারের তথ্য আপডেট হয়েছে",
    };
  } catch (error) {
    const msg = errorMessage(error);
    return { ok: false, action: "failed", message: msg, hint: connectionHint(msg) };
  }
};

const removeUserFromDevice = async (device, employee, pin) => {
  try {
    if (device.protocol === "ADMS") {
      if (!device.serialNumber) throw new Error("ADMS ডিভাইসের Serial Number নেই");
      const r = await queueAdmsCommand(device, {
        kind: "USER_DELETE",
        pin,
        content: `DATA DELETE USERINFO PIN=${pin}`,
        employee: employee._id,
      });
      return { ok: true, ...r, message: "মুছে ফেলার কমান্ড সারিতে রাখা হয়েছে — ডিভাইস পরের যোগাযোগে গ্রহণ করবে" };
    }
    const r = await deletePullUser(device, { pin });
    return {
      ok: true,
      ...r,
      message: r.action === "not_found" ? "ডিভাইসে এই ইউজার আগে থেকেই নেই" : "ডিভাইস থেকে ইউজার (আঙুলের ছাপসহ) মুছে গেছে",
    };
  } catch (error) {
    const msg = errorMessage(error);
    return { ok: false, action: "failed", message: msg, hint: connectionHint(msg) };
  }
};

module.exports = { pushUserToDevice, removeUserFromDevice, validPin, deviceName };
