const ZKLib = require("node-zklib");

const IP = "192.168.0.134";
const PORT = 4370;

async function main() {
  let zk;

  console.log("================================");
  console.log(" ZKTECO MB460 DIAGNOSTIC");
  console.log("================================");
  console.log("Device IP:", IP);
  console.log("Port:", PORT);
  console.log("Connecting...");

  try {
    zk = new ZKLib(IP, PORT, 10000, 5200);

    await zk.createSocket();

    console.log("\nSUCCESS: Device Connected!");

    // Available library methods
    console.log("\nAvailable Methods:");

    let proto = Object.getPrototypeOf(zk);

    while (proto && proto !== Object.prototype) {
      console.log(Object.getOwnPropertyNames(proto));
      proto = Object.getPrototypeOf(proto);
    }

    // Read device information
    console.log("\nReading Device Information...");

    const info = await zk.getInfo();

    // Read Serial Number using ZKTeco Options Protocol
    console.log("\nReading Serial Number...");

    try {
      const response = await zk.executeCmd(11, Buffer.from("~SerialNumber"));

      console.log("Raw Response:", response);
      console.log("Hex Response:", response.toString("hex"));
      console.log("Text Response:", response.toString("utf8"));

      const text = response.toString("utf8");

      const match = text.match(/(?:~?SerialNumber|SN)\s*=\s*([A-Z0-9-]+)/i);

      if (match) {
        console.log("\nFOUND SERIAL NUMBER:", match[1]);
      } else {
        console.log("\nSerial Number not decoded.");
        console.log("Please share the raw response.");
      }
    } catch (error) {
      console.log("SN Read Error:", error.message);
    }

    console.log("\n========== DEVICE INFO ==========");
    console.log(JSON.stringify(info, null, 2));

    console.log("\n========== SUMMARY ==========");
    console.log("User Count:", info.userCounts);
    console.log("Attendance Count:", info.logCounts);
    console.log("Log Capacity:", info.logCapacity);

    console.log("\nDiagnostic Completed!");
  } catch (error) {
    console.error("\nDEVICE ERROR:");

    console.error(error);

    if (error.err) {
      console.error("Details:", error.err);
    }
  } finally {
    if (zk) {
      try {
        await zk.disconnect();
        console.log("\nDisconnected Successfully.");
      } catch (error) {
        console.log("Disconnect Error:", error.message);
      }
    }
  }
}

main().catch(console.error);
