import { Router, type IRouter } from "express";
import { GetTelemetrySnapshotResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/telemetry/snapshot", (_req, res) => {
  const data = GetTelemetrySnapshotResponse.parse({
    vehicleId: "V01",
    speed: 4.8,
    direction: "FORWARD",
    steeringAngle: 42,
    lane: "CENTER",
    node: "N03",
    roadForm: "RIGHT_CURVE",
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

  res.json(data);
});

export default router;