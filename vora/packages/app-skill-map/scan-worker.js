// Runs one scan off the Host's event loop; scan.js reads the disk synchronously.
import { parentPort, workerData } from 'node:worker_threads'
import { scan } from './scan.js'

parentPort.postMessage(scan(workerData.prev, workerData.options))
