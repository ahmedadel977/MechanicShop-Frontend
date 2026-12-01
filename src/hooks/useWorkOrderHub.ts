import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import { api, getHubAccessToken } from '../api'

export type WorkOrderHubStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

const refreshableQueries = ['workOrders', 'workOrder', 'schedule', 'stats'] as const

export function useWorkOrderHub(enabled: boolean): WorkOrderHubStatus {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<WorkOrderHubStatus>('connecting')

  useEffect(() => {
    if (!enabled) {
      setStatus('disconnected')
      return
    }

    let stopped = false
    let retryTimer: number | undefined
    const connection = new HubConnectionBuilder()
      .withUrl(`${api.defaults.baseURL || ''}/hubs/workorders`, { accessTokenFactory: getHubAccessToken })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build()

    const refreshLiveData = () => {
      for (const queryKey of refreshableQueries) {
        void queryClient.invalidateQueries({ queryKey: [queryKey] })
      }
    }

    const scheduleStart = () => {
      if (stopped || retryTimer !== undefined) return
      setStatus('disconnected')
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined
        void start()
      }, 5000)
    }

    const start = async () => {
      if (stopped || connection.state !== HubConnectionState.Disconnected) return
      setStatus('connecting')
      try {
        await connection.start()
        setStatus('connected')
        refreshLiveData()
      } catch (error) {
        console.warn('SignalR connection failed; retrying in 5 seconds.', error)
        scheduleStart()
      }
    }

    connection.on('WorkOrdersChanged', refreshLiveData)
    connection.onreconnecting(() => setStatus('reconnecting'))
    connection.onreconnected(() => {
      setStatus('connected')
      refreshLiveData()
    })
    connection.onclose(scheduleStart)
    void start()

    return () => {
      stopped = true
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      void connection.stop()
    }
  }, [enabled, queryClient])

  return status
}
