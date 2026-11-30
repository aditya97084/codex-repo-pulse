"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditRepository = auditRepository;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function auditRepository(targetDir) {
    const hasLicense = fs.existsSync(path.join(targetDir, 'LICENSE'));
    const hasReadme = fs.existsSync(path.join(targetDir, 'README.md'));
    const hasContributing = fs.existsSync(path.join(targetDir, 'CONTRIBUTING.md'));
    const hasCIWorkflow = fs.existsSync(path.join(targetDir, '.github', 'workflows'));
    let score = 0;
    if (hasLicense)
        score += 30;
    if (hasReadme)
        score += 30;
    if (hasContributing)
        score += 20;
    if (hasCIWorkflow)
        score += 20;
    return {
        hasLicense,
        hasReadme,
        hasContributing,
        hasCIWorkflow,
        healthScore: score
    };
}
