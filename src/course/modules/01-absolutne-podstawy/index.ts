import type { CourseModule } from '../../types'
import lesson1 from './01-pierwsze-spotkanie'
import lesson2 from './02-obiekty-siatki-tryb-edycji'
import lesson3 from './03-precyzyjne-transformacje'

const courseModule: CourseModule = {
  title: "Moduł 1. Absolutne podstawy Blendera",
  lessons: [
    lesson1,
    lesson2,
    lesson3,
    { number: 4, title: "Pierwsze prawdziwe modelowanie", topics: [] },
    { number: 5, title: "Topologia i poprawna geometria", topics: [] },
    { number: 6, title: "Modyfikatory: Mirror i Array", topics: [] },
    { number: 7, title: "Modyfikatory: Bevel, Solidify i Subdivision Surface", topics: [] },
    { number: 8, title: "Sylwetka, proporcje i referencje", topics: [] },
    { number: 9, title: "Organizacja sceny i ponowne używanie modeli", topics: [] },
    { number: 10, title: "Projekt 1: Mały obóz podróżników", topics: [] },
  ],
}

export default courseModule
