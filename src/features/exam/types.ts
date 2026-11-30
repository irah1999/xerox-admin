export type ExamStatus = 'in_progress' | 'completed'

export type ExamTopic = {
  id: number
  exam_id: number
  sort_order: number
  title: string
  drive_link: string | null
  is_completed: boolean
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type Exam = {
  id: number
  title: string
  description: string | null
  drive_link: string | null
  status: ExamStatus
  completed_at: string | null
  created_at: string
  updated_at: string
  total_topics: number
  completed_topics: number
}

export type ExamDetail = Exam & {
  topics: ExamTopic[]
}
