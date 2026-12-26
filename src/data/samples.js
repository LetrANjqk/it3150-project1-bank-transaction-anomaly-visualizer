export const SAMPLES = {
  basicCycle: {
    id: 'basicCycle',
    name: 'Chu trình rửa tiền cơ bản (6 tài khoản)',
    description:
      'Bao gồm chu trình T00001 -> T00002 -> T00003 -> T00001 theo thời gian tăng dần và giao dịch trùng cặp tài khoản để minh họa gộp cạnh.',
    data: `# Chu trinh 3 dinh theo thoi gian tang dan + gop canh
T00001 T00002 1500 08:15:00 ATM01
T00001 T00002 500 08:18:00 ATM02
T00002 T00003 1800 08:25:30 ATM02
T00003 T00001 1600 08:40:10 ATM01
T00001 T00004 900 09:00:00 ATM03
T00004 T00005 700 09:15:00 ATM03
T00005 T00006 650 09:30:00 ATM04
T00006 T00002 400 09:45:00 ATM04`,
  },

  maxFlowBottleneck: {
    id: 'maxFlowBottleneck',
    name: 'Mạng luồng cực đại & Min-Cut (8 tài khoản)',
    description:
      'Gồm nhiều nhánh song song, cạnh hai chiều T00003 <-> T00004 và các nút cổ chai rõ rệt giữa T00001 và T00008.',
    data: `# Mang luong tu T00001 den T00008 co canh 2 chieu
T00001 T00002 1000 08:00:00 ATM01
T00001 T00003 800 08:05:00 ATM01
T00002 T00004 600 08:10:00 ATM02
T00002 T00005 500 08:12:00 ATM02
T00003 T00004 400 08:15:00 ATM03
T00004 T00003 300 08:20:00 ATM03
T00003 T00006 700 08:25:00 ATM04
T00004 T00007 500 08:30:00 ATM04
T00005 T00007 600 08:35:00 ATM05
T00006 T00008 650 08:40:00 ATM05
T00007 T00008 900 08:45:00 ATM06`,
  },

  edgeCasesSample: {
    id: 'edgeCasesSample',
    name: 'Kiểm tra trường hợp biên (4 tài khoản hợp lệ)',
    description:
      'Cố ý chứa dòng comment, dòng trống, tự chuyển (from == to), số tiền <= 0 và sai định dạng giờ để kiểm tra validator.',
    data: `# Du lieu co truong hop bien
T00001 T00002 1000 08:00:00 ATM01

T00002 T00002 300 08:05:00 ATM01
T00002 T00003 0 08:10:00 ATM02
T00002 T00003 -500 08:12:00 ATM02
T00003 T00004 750 25:00:00 ATM03
T00004 T00005 600 08:30:00 ATM04
T00005 T00001 400 08:45:00 ATM01`,
  },

  multiCluster12: {
    id: 'multiCluster12',
    name: 'Đa cụm giao dịch mở rộng (12 tài khoản)',
    description:
      '12 tài khoản, 18 giao dịch qua 6 ATM với chu trình độ dài 3 & 4 theo thời gian tăng dần, cạnh song song gộp tiền và cạnh 2 chiều.',
    data: `# Cum 1: Chu trinh 3 dinh (08:00 -> 08:30) + gop canh T00001 -> T00002
T00001 T00002 2500 08:00:00 ATM01
T00001 T00002 1000 08:05:00 ATM02
T00002 T00003 3000 08:15:00 ATM02
T00003 T00001 2800 08:30:00 ATM01
# Cau noi 2 chieu giua cum 1 va cum 2
T00003 T00004 1400 08:40:00 ATM03
T00004 T00003 900 08:45:00 ATM03
T00004 T00005 2000 08:55:00 ATM03
# Cum 2: Chu trinh 4 dinh (09:00 -> 09:50) + canh 2 chieu T00007 <-> T00008
T00005 T00006 1800 09:00:00 ATM04
T00006 T00007 1600 09:20:00 ATM04
T00007 T00008 1500 09:35:00 ATM05
T00008 T00005 1400 09:50:00 ATM05
T00008 T00007 500 10:00:00 ATM05
# Cum 3: Phan tan qua dau moi T00009 ve T00012 + gop canh T00005 -> T00009
T00005 T00009 2200 10:15:00 ATM04
T00005 T00009 800 10:18:00 ATM06
T00009 T00010 1700 10:30:00 ATM06
T00009 T00011 1200 10:40:00 ATM01
T00010 T00012 1300 10:55:00 ATM06
T00011 T00012 1100 11:10:00 ATM02`,
  },
};
