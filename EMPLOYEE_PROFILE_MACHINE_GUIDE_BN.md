# Employee Profile + মেশিন ম্যানেজমেন্ট

## নতুন/বদলানো ফাইল
Backend
- models/SalaryIncrement.js (নতুন) — বেতন পরিবর্তনের ইতিহাস
- models/DeviceCommand.js (নতুন) — ADMS ডিভাইসের জন্য কমান্ড কিউ
- services/deviceUserService.js (নতুন) — মেশিনে user add/update/delete
- controllers/employeeProfileController.js (নতুন)
- routes/employeeRoutes.js, controllers/employeeController.js, controllers/admsController.js, services/deviceSyncService.js (বদলানো)

Frontend
- pages/EmployeeProfile.jsx (নতুন), components/employees/MachinePanel.jsx (নতুন)
- pages/AllEmployees.jsx, routes/AppRoutes.jsx (বদলানো)

## নতুন API (ADMIN/HR পরিবর্তন করতে পারবে, ACCOUNTS শুধু দেখবে)
- GET  /api/employees/:id/profile
- POST /api/employees/:id/increments
- GET  /api/employees/:id/machine
- POST /api/employees/:id/machine/push    { devices: [{ deviceId, deviceUserId }] }
- POST /api/employees/:id/machine/remove  { devices: [deviceId] }

## মেশিনে যা যায়
শুধু ইউজার (PIN + ইংরেজি নাম, সর্বোচ্চ ২৪ অক্ষর)। আঙুলের ছাপ মেশিনেই দিতে হবে।
PULL (LAN, 192.168.0.x) ডিভাইসে সঙ্গে সঙ্গে হয়। ADMS ডিভাইসে কমান্ড কিউতে যায়, ডিভাইস পরের যোগাযোগে নেয়।
