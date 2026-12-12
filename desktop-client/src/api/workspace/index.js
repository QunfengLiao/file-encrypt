import http from '@/utils/http'

export const getOverview = () => http.get('/workspace/overview')
