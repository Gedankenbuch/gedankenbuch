import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import db from '@/services/db'

import { entryDate, type EntryMoment } from '@/utils/entryTime'
export const useStatsStore = defineStore('stats', () => {
  const data = ref<(EntryMoment & { wordCount: number })[]>([])
  const loading = ref(false)

  const totalEntries = computed(() => data.value.length)

  const totalWords = computed(() => {
    return data.value.reduce((sum, item) => sum + (item.wordCount || 0), 0)
  })

  const avgWords = computed(() => {
    if (data.value.length === 0) return 0
    return Math.round(totalWords.value / data.value.length)
  })

  // Years derived from STATS data (consistent with other metrics)
  const years = computed(() => {
    if (data.value.length === 0) return []
    const yearsSet = new Set(data.value.map(item => entryDate(item).getFullYear()))
    return Array.from(yearsSet).sort((a, b) => a - b)
  })

  // Entry counts derived from STATS data
  const entriesPerYear = computed(() => {
    const counts: Record<number, number> = {}
    data.value.forEach((item) => {
      const year = entryDate(item).getFullYear()
      counts[year] = (counts[year] || 0) + 1
    })
    return counts
  })

  // Word counts derived from STATS data
  const wordsPerYear = computed(() => {
    const counts: Record<number, number> = {}
    data.value.forEach((item) => {
      const year = entryDate(item).getFullYear()
      counts[year] = (counts[year] || 0) + (item.wordCount || 0)
    })
    return counts
  })

  /** Entries change between visits, so every visit loads again; until then the last ones show */
  async function fetchStats() {
    if (loading.value) return
    loading.value = true
    try {
      data.value = await db.getAllEntryWordCounts()
    } catch (error) {
      console.error('Failed to fetch stats:', error)
    } finally {
      loading.value = false
    }
  }

  function getEntriesPerMonth(year: number) {
    const counts: Record<number, number> = {}
    data.value.forEach((item) => {
      if (entryDate(item).getFullYear() !== year) return
      const month = entryDate(item).getMonth() + 1
      counts[month] = (counts[month] || 0) + 1
    })
    return counts
  }

  function getWordsPerMonth(year: number) {
    const counts: Record<number, number> = {}
    data.value.forEach((item) => {
      if (entryDate(item).getFullYear() !== year) return
      const month = entryDate(item).getMonth() + 1
      counts[month] = (counts[month] || 0) + (item.wordCount || 0)
    })
    return counts
  }

  return {
    data,
    loading,
    totalEntries,
    totalWords,
    avgWords,
    years,
    entriesPerYear,
    wordsPerYear,
    fetchStats,
    getEntriesPerMonth,
    getWordsPerMonth,
  }
})
