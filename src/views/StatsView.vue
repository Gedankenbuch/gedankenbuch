<template>
  <div class="max-w-2xl mx-auto px-6 py-6 space-y-8 animate-fade-in pb-20">
    <header class="text-center space-y-1">
      <h1 class="text-3xl font-serif text-gray-900 dark:text-gray-100 tracking-tight">
        {{ $t('stats.title') }}
      </h1>
      <p class="text-sm text-gray-500 dark:text-gray-400 uppercase tracking-widest">
        {{ $t('stats.yearsOfWriting', { n: stats.years.length }) }}
      </p>
    </header>

    <!-- Key Stats Grid -->
    <div class="grid grid-cols-3 gap-4 text-center">
      <div class="space-y-0.5">
        <div
          class="text-3xl font-light text-gray-900 dark:text-gray-100"
          data-test="stats-total-entries"
        >
          {{ stats.totalEntries }}
        </div>
        <div class="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          {{ $t('stats.entries') }}
        </div>
      </div>
      <div class="space-y-0.5">
        <div class="text-3xl font-light text-gray-900 dark:text-gray-100">
          {{ stats.totalWords.toLocaleString() }}
        </div>
        <div class="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          {{ $t('stats.words') }}
        </div>
      </div>
      <div class="space-y-0.5">
        <div class="text-3xl font-light text-gray-900 dark:text-gray-100">
          {{ stats.avgWords }}
        </div>
        <div class="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          {{ $t('stats.avgWords') }}
        </div>
      </div>
    </div>

    <!-- Toggle & Charts Section -->
    <div v-if="stats.years.length" class="space-y-8">
      
      <!-- Metric Toggle -->
      <div class="flex justify-center">
        <div class="inline-flex rounded-md shadow-sm" role="group">
          <button
            type="button"
            class="px-4 py-1.5 text-xs font-medium tracking-wider uppercase border border-gray-200 dark:border-gray-700 rounded-l-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            :class="metric === 'count' ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white' : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400'"
            @click="metric = 'count'"
          >
            {{ $t('stats.entries') }}
          </button>
          <button
            type="button"
            class="px-4 py-1.5 text-xs font-medium tracking-wider uppercase border-t border-b border-r border-gray-200 dark:border-gray-700 rounded-r-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            :class="metric === 'words' ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white' : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400'"
            @click="metric = 'words'"
          >
            {{ $t('stats.words') }}
          </button>
        </div>
      </div>

      <!-- Yearly Activity -->
      <div class="space-y-2">
        <h2 class="text-center text-sm font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest">
          {{ $t('stats.yearlyOverview') }}
        </h2>
        <div class="h-64 opacity-90 hover:opacity-100 transition-opacity duration-500">
          <Bar :data="yearChartData" :options="yearChartOptions" />
        </div>
        <p class="text-center text-xs text-gray-300 dark:text-gray-600 font-light italic">
          {{ $t('stats.tapYearBreakdown') }}
        </p>
      </div>

      <!-- Monthly Activity (Conditional) -->
      <div v-if="selectedYear" class="space-y-2 animate-fade-in-up">
        <h2 class="text-center text-sm font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
          {{ $t('stats.yearBreakdown', { year: selectedYear }) }}
        </h2>

        <!-- Selected Year Stats -->
        <div class="grid grid-cols-3 gap-2 text-center pb-2">
          <div class="space-y-0.5">
            <div class="text-xl font-light text-gray-900 dark:text-gray-100">
              {{ selectedYearStats.entries }}
            </div>
            <div class="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {{ $t('stats.entries') }}
            </div>
          </div>
          <div class="space-y-0.5">
            <div class="text-xl font-light text-gray-900 dark:text-gray-100">
              {{ selectedYearStats.words.toLocaleString() }}
            </div>
            <div class="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {{ $t('stats.words') }}
            </div>
          </div>
          <div class="space-y-0.5">
            <div class="text-xl font-light text-gray-900 dark:text-gray-100">
              {{ selectedYearStats.avg }}
            </div>
            <div class="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {{ $t('stats.avgWords') }}
            </div>
          </div>
        </div>

        <div class="h-64 opacity-90 hover:opacity-100 transition-opacity duration-500">
          <Bar :data="monthChartData" :options="monthChartOptions" />
        </div>
        <p class="text-center text-xs text-gray-300 dark:text-gray-600 font-light italic">
          {{ $t('stats.tapMonthLife') }}
        </p>
      </div>

      <TagUsage :year="selectedYear" />
    </div>

    <div v-else-if="!stats.loading" class="text-center py-20 text-gray-400 italic font-serif">
      {{ $t('stats.startWriting') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Bar } from 'vue-chartjs'
import { useI18n } from 'vue-i18n'
import {
  Chart,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  type ChartOptions,
  type ChartData,
} from 'chart.js'
import TagUsage from '@/components/TagUsage.vue'
import { useStatsStore } from '@/stores/stats'

const stats = useStatsStore()
const router = useRouter()
const { locale } = useI18n()

Chart.register(BarElement, CategoryScale, LinearScale, Tooltip)
Chart.defaults.font.family = "'Inter', sans-serif"
Chart.defaults.color = '#9ca3af' // gray-400

type Metric = 'count' | 'words'
const metric = ref<Metric>('count')

const selectedYear = ref<number | null>(null)
const entriesPerMonth = computed(() =>
  selectedYear.value ? stats.getEntriesPerMonth(selectedYear.value) : {},
)
const wordsPerMonth = computed(() =>
  selectedYear.value ? stats.getWordsPerMonth(selectedYear.value) : {},
)

const selectedYearStats = computed(() => {
  if (!selectedYear.value) return { entries: 0, words: 0, avg: 0 }
  const totalEntries = stats.entriesPerYear[selectedYear.value] || 0
  const totalWords = stats.wordsPerYear[selectedYear.value] || 0
  const avg = totalEntries ? Math.round(totalWords / totalEntries) : 0
  return { entries: totalEntries, words: totalWords, avg }
})

// Dynamic color based on theme would be ideal, but simple slate-800/gray-200 works for now
const barColor = '#4b5563' // slate-600
const barHoverColor = '#1f2937' // slate-800

const yearChartData = computed<ChartData<'bar'>>(() => {
  const source = metric.value === 'count' ? stats.entriesPerYear : stats.wordsPerYear
  return {
    labels: stats.years,
    datasets: [
      {
        data: stats.years.map((y) => source[y] || 0),
        backgroundColor: barColor,
        hoverBackgroundColor: barHoverColor,
        borderRadius: 2,
        barThickness: 'flex' as const,
        maxBarThickness: 32,
      },
    ],
  }
})

const monthChartData = computed<ChartData<'bar'>>(() => {
  if (!selectedYear.value) return { labels: [], datasets: [] }
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
  const source = metric.value === 'count' ? entriesPerMonth.value : wordsPerMonth.value
  return {
    labels: months.map((m) =>
      new Date(0, m - 1).toLocaleString(locale.value, { month: 'short' }),
    ),
    datasets: [
      {
        data: months.map((m) => source[m] || 0),
        backgroundColor: barColor,
        hoverBackgroundColor: barHoverColor,
        borderRadius: 2,
        barThickness: 'flex' as const,
        maxBarThickness: 32,
      },
    ],
  }
})

const commonOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#1f2937',
      padding: 12,
      cornerRadius: 4,
      displayColors: false,
      titleFont: { size: 13, weight: 'normal' },
      bodyFont: { size: 13, weight: 'bold' },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      display: true, 
      grid: { display: true },
    },
    x: {
      grid: { display: true },
      ticks: {
        font: { size: 11 },
      },
      border: { display: false },
    },
  },
}

const yearChartOptions = computed<ChartOptions<'bar'>>(() => ({
  ...commonOptions,
  onClick: (event, elements) => {
    if (elements.length > 0) {
      const index = elements[0].index
      selectedYear.value = stats.years[index]
    }
  },
}))

const monthChartOptions = computed<ChartOptions<'bar'>>(() => ({
  ...commonOptions,
  onClick: (event, elements) => {
    if (elements.length > 0 && selectedYear.value) {
      const monthIndex = elements[0].index
      const month = monthIndex + 1
      router.push({ name: 'life', query: { year: selectedYear.value, month } })
    }
  },
}))

watch(() => stats.years, (newYears) => {
   if (!selectedYear.value && newYears.length > 0) {
    selectedYear.value = newYears[newYears.length - 1]
  }
})

onMounted(async () => {
  await stats.fetchStats()
  
  if (!selectedYear.value && stats.years.length > 0) {
    selectedYear.value = stats.years[stats.years.length - 1]
  }
})
</script>
