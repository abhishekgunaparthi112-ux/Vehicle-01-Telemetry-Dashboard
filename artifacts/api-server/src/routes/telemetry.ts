import { Router, type IRouter } from "express";
import {
  GetTelemetrySnapshotResponse,
  PostTelemetryBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const initialTelemetry = GetTelemetrySnapshotResponse.parse({
  vehicleId: "V01",
  speed: 4.8,
  direction: "FORWARD",
  steeringAngle: 42,
  lane: "CENTER",
  node: "N03",
  roadForm: "RIGHT_CURVE",
  roadData: "RIGHT CURVE AHEAD",
  status: "MOVING",
  obstacle: false,
  buzzer: false,
  ultrasonic: {
    front: 42,
    left: 75,
    right: 31,
  },
  ir: {
    value: 1,
    laneDetected: true,
  },
  radio: {
    txPackets: 1248,
    rxPackets: 1197,
    packetLoss: 4.1,
    latency: 32,
    connected: true,
    signal: -58,
  },
  motors: {
    motorA: { rpm: 186, current: 0.72, pwm: 64, direction: "FORWARD" },
    motorB: { rpm: 183, current: 0.69, pwm: 63, direction: "FORWARD" },
    motorC: { rpm: 188, current: 0.74, pwm: 65, direction: "FORWARD" },
    motorD: { rpm: 185, current: 0.71, pwm: 64, direction: "FORWARD" },
  },
  hall: {
    rpm: 186,
    pulses: 1284,
    distance: 42.6,
  },
  ldr: {
    raw: 2840,
    percentage: 72,
  },
  system: {
    esp32: true,
    ultrasonic: true,
    ir: true,
    radioTx: true,
    radioRx: true,
    hall: true,
    ldr: true,
    buzzer: true,
    motorDriver: true,
  },
});

let latestTelemetry = initialTelemetry;

function normalizeFogNetTelemetry(input: Extract<ReturnType<typeof PostTelemetryBody.parse>, { vehicle_id: string }>) {
  return GetTelemetrySnapshotResponse.parse({
    vehicleId: input.vehicle_id,
    speed: input.speed,
    direction: input.status === "STOPPED" ? "STOPPED" : "FORWARD",
    steeringAngle: 0,
    lane: "CENTER",
    node: input.node,
    roadForm: input.road_data,
    roadData: input.road_data,
    status: input.status,
    obstacle: input.obstacle,
    buzzer: input.buzzer,
    ultrasonic: {
      front: input.front_distance,
      left: input.left_distance,
      right: input.right_distance,
    },
    ir: {
      value: 0,
      laneDetected: true,
    },
    radio: {
      txPackets: 0,
      rxPackets: 0,
      packetLoss: 0,
      latency: 0,
      connected: true,
      signal: 0,
    },
    motors: {
      motorA: { rpm: 0, current: 0, pwm: 0, direction: "STOPPED" },
      motorB: { rpm: 0, current: 0, pwm: 0, direction: "STOPPED" },
      motorC: { rpm: 0, current: 0, pwm: 0, direction: "STOPPED" },
      motorD: { rpm: 0, current: 0, pwm: 0, direction: "STOPPED" },
    },
    hall: {
      rpm: 0,
      pulses: 0,
      distance: 0,
    },
    ldr: {
      raw: 0,
      percentage: 0,
    },
    system: {
      esp32: true,
      ultrasonic: true,
      ir: false,
      radioTx: false,
      radioRx: false,
      hall: false,
      ldr: false,
      buzzer: input.buzzer,
      motorDriver: false,
    },
  });
}

router.get("/telemetry/snapshot", (_req, res) => {
  res.json(latestTelemetry);
});

router.post("/telemetry", (req, res) => {
  const result = PostTelemetryBody.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      error: "Invalid telemetry payload",
      details: result.error.flatten(),
    });
    return;
  }

  latestTelemetry = "vehicle_id" in result.data
    ? normalizeFogNetTelemetry(result.data)
    : result.data;
  res.json({
    accepted: true,
    vehicleId: latestTelemetry.vehicleId,
    receivedAt: new Date().toISOString(),
  });
});

export default router;