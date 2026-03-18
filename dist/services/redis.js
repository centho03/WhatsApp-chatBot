"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSession = getSession;
exports.setSession = setSession;
exports.updateState = updateState;
exports.clearSession = clearSession;
const ioredis_1 = __importDefault(require("ioredis"));
const redis = new ioredis_1.default(process.env.REDIS_URL);
const SESSION_TTL = 60 * 60 * 4; // 4 hours — user gets fresh welcome after being away 4+ hours
async function getSession(phone) {
    const data = await redis.get(`session:${phone}`);
    if (!data)
        return null;
    return JSON.parse(data);
}
async function setSession(phone, session) {
    await redis.set(`session:${phone}`, JSON.stringify(session), "EX", SESSION_TTL);
}
async function updateState(phone, state) {
    const session = await getSession(phone);
    if (session) {
        await setSession(phone, { ...session, state });
    }
}
async function clearSession(phone) {
    await redis.del(`session:${phone}`);
}
