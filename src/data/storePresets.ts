import type { StoreCameraPreset } from '../types/shopwatch';

export const STORE_CAMERA_PRESETS: StoreCameraPreset[] = [
  {
    storeId: 'STR-01',
    storeName: 'Flagship Market Downtown',
    cameraId: 'CAM-01',
    cameraLabel: 'Cam 01 · Main Floor & Checkout',
    location: 'North Entrance · Produce · Beverages · Checkout',
    maxCapacity: 24,
    countingLine: {
      id: 'LINE-MAIN-ENTRY',
      name: 'Main Entrance Line',
      start: { x: 0.06, y: 0.78 },
      end: { x: 0.30, y: 0.78 },
      entryDirection: 'negative',
    },
    zones: [
      {
        id: 'ZONE-PRODUCE',
        name: 'Fresh Produce',
        type: 'browse',
        color: '#39FF88',
        productName: 'Fresh Produce',
        brandName: 'Fresh Produce',
        skuTag: '',
        points: [
          { x: 0.07, y: 0.14 },
          { x: 0.36, y: 0.14 },
          { x: 0.36, y: 0.56 },
          { x: 0.07, y: 0.56 },
        ],
      },
      {
        id: 'ZONE-PROMO',
        name: 'Energy Drinks',
        type: 'browse',
        color: '#8B35FF',
        productName: 'Energy Drinks',
        brandName: 'Energy Drinks',
        skuTag: '',
        points: [
          { x: 0.40, y: 0.18 },
          { x: 0.64, y: 0.18 },
          { x: 0.64, y: 0.54 },
          { x: 0.40, y: 0.54 },
        ],
      },
      {
        id: 'ZONE-BEVERAGE',
        name: 'Cold Beverages',
        type: 'browse',
        color: '#B6FF00',
        productName: 'Cold Beverages',
        brandName: 'Cold Beverages',
        skuTag: '',
        points: [
          { x: 0.68, y: 0.12 },
          { x: 0.94, y: 0.12 },
          { x: 0.94, y: 0.52 },
          { x: 0.68, y: 0.52 },
        ],
      },
      {
        id: 'ZONE-CHECKOUT',
        name: 'Impulse Snacks',
        type: 'queue',
        color: '#BD5CFF',
        productName: 'Impulse Snacks',
        brandName: 'Impulse Snacks',
        skuTag: '',
        points: [
          { x: 0.48, y: 0.60 },
          { x: 0.92, y: 0.60 },
          { x: 0.92, y: 0.90 },
          { x: 0.48, y: 0.90 },
        ],
      },
    ],
    thresholds: {
      maxOccupancy: 14,
      maxQueueLength: 4,
      maxQueueWaitSec: 45,
    },
  },
  {
    storeId: 'STR-02',
    storeName: 'Westside Express Market',
    cameraId: 'CAM-02',
    cameraLabel: 'Cam 02 · Grab-and-Go & Express Checkout',
    location: 'South Entrance · Bakery · Grab-and-Go · Express',
    maxCapacity: 18,
    countingLine: {
      id: 'LINE-WEST-ENTRY',
      name: 'Vestibule Counting Line',
      start: { x: 0.08, y: 0.80 },
      end: { x: 0.34, y: 0.80 },
      entryDirection: 'negative',
    },
    zones: [
      {
        id: 'ZONE-BAKERY',
        name: 'Bakery & Pastries',
        type: 'browse',
        color: '#39FF88',
        productName: 'Bakery & Pastries',
        brandName: 'Bakery & Pastries',
        skuTag: '',
        points: [
          { x: 0.08, y: 0.15 },
          { x: 0.38, y: 0.15 },
          { x: 0.38, y: 0.56 },
          { x: 0.08, y: 0.56 },
        ],
      },
      {
        id: 'ZONE-GRABGO',
        name: 'Grab-and-Go Meals',
        type: 'browse',
        color: '#8B35FF',
        productName: 'Grab-and-Go Meals',
        brandName: 'Grab-and-Go Meals',
        skuTag: '',
        points: [
          { x: 0.43, y: 0.14 },
          { x: 0.91, y: 0.14 },
          { x: 0.91, y: 0.48 },
          { x: 0.43, y: 0.48 },
        ],
      },
      {
        id: 'ZONE-EXPRESS-Q',
        name: 'Confectionery',
        type: 'queue',
        color: '#BD5CFF',
        productName: 'Confectionery',
        brandName: 'Confectionery',
        skuTag: '',
        points: [
          { x: 0.46, y: 0.58 },
          { x: 0.91, y: 0.58 },
          { x: 0.91, y: 0.89 },
          { x: 0.46, y: 0.89 },
        ],
      },
    ],
    thresholds: {
      maxOccupancy: 12,
      maxQueueLength: 3,
      maxQueueWaitSec: 35,
    },
  },
];

export interface MultiCamFeedConfig {
  id: string;
  label: string;
  zoneFocus: string;
  crop: { sx: number; sy: number; sw: number; sh: number };
  storeId: string;
}

export const MULTI_CAM_WALL_FEEDS: MultiCamFeedConfig[] = [
  {
    id: 'CAM-01',
    label: 'CAM-01 · Main Floor Wide',
    zoneFocus: 'Full Entrance, Aisles & Checkout',
    crop: { sx: 0, sy: 0, sw: 1, sh: 1 },
    storeId: 'STR-01',
  },
  {
    id: 'CAM-02',
    label: 'CAM-02 · Fresh Produce',
    zoneFocus: 'Fresh Produce Section',
    crop: { sx: 0.03, sy: 0.08, sw: 0.42, sh: 0.56 },
    storeId: 'STR-01',
  },
  {
    id: 'CAM-03',
    label: 'CAM-03 · Drinks & Beverages',
    zoneFocus: 'Energy Drinks + Cold Beverages',
    crop: { sx: 0.38, sy: 0.08, sw: 0.58, sh: 0.52 },
    storeId: 'STR-01',
  },
  {
    id: 'CAM-04',
    label: 'CAM-04 · Checkout Lanes',
    zoneFocus: 'Checkout Queue & Impulse Snacks',
    crop: { sx: 0.44, sy: 0.52, sw: 0.54, sh: 0.46 },
    storeId: 'STR-01',
  },
];

export const WEEKLY_MATRIX_HOURS = [
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
];

export const WEEKLY_TRAFFIC_BASELINE: Array<{ day: string; hourly: number[] }> = [
  { day: 'Mon', hourly: [42, 68, 95, 118, 102, 86, 74, 112, 94, 51] },
  { day: 'Tue', hourly: [38, 72, 104, 121, 98, 82, 79, 108, 88, 49] },
  { day: 'Wed', hourly: [45, 79, 126, 134, 114, 96, 85, 122, 98, 55] },
  { day: 'Thu', hourly: [54, 92, 148, 162, 189, 142, 115, 138, 109, 62] },
  { day: 'Fri', hourly: [61, 108, 156, 174, 168, 152, 144, 186, 164, 92] },
  { day: 'Sat', hourly: [78, 142, 198, 214, 206, 184, 162, 149, 118, 74] },
  { day: 'Sun', hourly: [64, 116, 168, 179, 154, 132, 108, 86, 62, 34] },
];

export const SHOPWATCH_SOLIDITY_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ShopWatchAuditRegistry
 * @notice Stores cryptographic SHA-256 fingerprints of canonical retail exposure & traffic reports.
 *         Never stores raw video, frames, or personally identifiable customer data.
 */
contract ShopWatchAuditRegistry {
    struct ReportRecord {
        bytes32 reportHash;
        string storeRef;
        uint256 periodStart;
        uint256 periodEnd;
        address submitter;
        uint256 registeredAt;
        bool exists;
    }

    struct ApprovalEvent {
        address reviewer;
        string status;
        uint256 timestamp;
    }

    mapping(string => ReportRecord) private reports;
    mapping(string => ApprovalEvent[]) private approvals;

    event ReportRegistered(
        string indexed reportId,
        bytes32 reportHash,
        string storeRef,
        uint256 periodStart,
        uint256 periodEnd,
        address indexed submitter
    );

    event ApprovalRecorded(
        string indexed reportId,
        address indexed reviewer,
        string status,
        uint256 timestamp
    );

    function registerReport(
        string calldata reportId,
        bytes32 reportHash,
        string calldata storeRef,
        uint256 periodStart,
        uint256 periodEnd
    ) external {
        require(!reports[reportId].exists, "Report ID already registered");
        require(reportHash != bytes32(0), "Invalid report hash");

        reports[reportId] = ReportRecord({
            reportHash: reportHash,
            storeRef: storeRef,
            periodStart: periodStart,
            periodEnd: periodEnd,
            submitter: msg.sender,
            registeredAt: block.timestamp,
            exists: true
        });

        emit ReportRegistered(reportId, reportHash, storeRef, periodStart, periodEnd, msg.sender);
    }

    function verifyReport(
        string calldata reportId,
        bytes32 submittedHash
    ) external view returns (bool) {
        if (!reports[reportId].exists) return false;
        return reports[reportId].reportHash == submittedHash;
    }

    function recordApproval(
        string calldata reportId,
        string calldata status
    ) external {
        require(reports[reportId].exists, "Report not found");
        approvals[reportId].push(ApprovalEvent({
            reviewer: msg.sender,
            status: status,
            timestamp: block.timestamp
        }));
        emit ApprovalRecorded(reportId, msg.sender, status, block.timestamp);
    }

    function getReport(
        string calldata reportId
    ) external view returns (ReportRecord memory, ApprovalEvent[] memory) {
        require(reports[reportId].exists, "Report not found");
        return (reports[reportId], approvals[reportId]);
    }
}`;
