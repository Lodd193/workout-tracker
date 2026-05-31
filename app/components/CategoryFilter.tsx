import { ExerciseCategory } from '@/lib/types'
import { ALL_CATEGORIES, CATEGORY_LABELS } from '@/lib/exercises'

interface CategoryFilterProps {
  selectedCategory: ExerciseCategory | 'all'
  onSelectCategory: (category: ExerciseCategory | 'all') => void
}

export default function CategoryFilter({ selectedCategory, onSelectCategory }: CategoryFilterProps) {
  const categories = ['all', ...ALL_CATEGORIES] as const

  return (
    <div className="flex gap-3 overflow-x-auto pb-2 whitespace-nowrap">
      {categories.map((category) => {
        const isActive = selectedCategory === category
        const label = category === 'all' ? 'All' : CATEGORY_LABELS[category as ExerciseCategory]

        return (
          <button
            key={category}
            onClick={() => onSelectCategory(category)}
            className={`px-5 py-3 rounded-lg text-base font-semibold transition-all duration-200 flex-shrink-0
                       ${
                         isActive
                           ? 'bg-lime-400 text-black shadow-lg shadow-lime-400/20 scale-105'
                           : 'bg-[#1A1A1A] text-zinc-300 hover:bg-[#222222] hover:text-white border border-[#222222]'
                       }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
