# Instrukcje dla agentów

Projekt to prywatna, polskojęzyczna strona do nauki Blendera przez quizy i ćwiczenia praktyczne.

## Od czego zacząć

Codex wczytuje ten `AGENTS.md` jako instrukcję repozytorium. Jeśli lokalny katalog `docs/` jest dostępny, przed zmianą otwórz właściwe pliki z poniższej mapy. Git pomija ten katalog. [Dokumentacja Codexa](https://learn.chatgpt.com/docs/agent-configuration/agents-md)

| Zadanie | Dokumentacja |
| --- | --- |
| Znajdowanie plików, dodawanie modułu, lekcji lub tematu, reorganizacja | [Architektura](docs/AI/ARCHITECTURE.md) |
| Pisanie pytań, ocenianie, powtórki w „Cała lekcja” | [Tworzenie pytań](docs/AI/QUESTIONS.md) |
| Zmiana zachowania Viewportu, menu i skrótów | [Symulator Blendera](docs/AI/BLENDER_SIMULATOR.md) |
| Zasady programowania i weryfikacja | [Standardy pracy](docs/AI/ENGINEERING.md) |
| Opis funkcji dostępnych na stronie | [Katalog funkcji](docs/functions/README.md) |

## Zasady projektu

- Umieszczaj treść według hierarchii moduł → lekcja → temat. Docelowy układ źródeł i ścieżki używane obecnie są opisane w architekturze. Wspólny symulator rozwijaj jako osobny obszar w `src/`.
- Pisz jednoznaczne polecenia. Dobieraj liczbę pytań do tematu i preferuj kilka krótkich, skupionych pytań. W „Cała lekcja” pokazuj każde równoważne pytanie lub ćwiczenie tylko raz.
- Łącz teorię z praktyką, kładąc nacisk na wykonanie czynności. Przy pytaniach wyboru stosuj wiarygodne błędne odpowiedzi oparte na typowych pomyłkach. Unikaj podpowiedzi wynikających z długości i sposobu sformułowania opcji.
- W temacie i w „Cała lekcja” układaj sesję w tej kolejności: teoria → schematy i dopasowania → symulator. Losuj pytania wewnątrz każdej grupy oraz kolejność stałych opcji w każdym pytaniu wyboru, zachowując poprawną odpowiedź.
- Zachowuj styl zadań. W lekcji 1, temacie 3 „Interfejs Blendera”, quiz wyboru i schemat mają tę samą nawigację, pasek postępu, kartę i informację zwrotną. Dostosuj skalę wewnątrz schematu, żeby etykiety i klikalne obszary były czytelne. Sprawdź oba typy zadań przed odpowiedzią i po niej.
- Przed dodaniem operacji odtwórz ją w Blenderze. Odwzoruj domyślne skróty, położenie sterowania i ścieżki menu, w tym menu kontekstowe, gdy Blender je udostępnia. Zaimplementowana operacja ma być dostępna w każdym ćwiczeniu, w którym pozwala na nią aktualny tryb i stan sceny. Ograniczenia dydaktyczne opisuj i zawężaj do danego zadania.
- Używaj wspólnego Viewportu i panelu Item. Nowe ćwiczenie zaczyna się z zamkniętym Item. Uczeń otwiera go klawiszem `N` i odczytuje w nim wartości transformacji.
- Przy każdej nowej funkcji strony lub jej lokalnej obsługi dodaj opis w `docs/functions/` w ramach tej samej zmiany. Podaj, co funkcja robi, jak jej użyć, jakie ma warunki lub ograniczenia i jak sprawdzić jej działanie. Dopisz odnośnik w spisie. Każdą nową funkcję symulatora opisz w osobnym pliku w `docs/functions/Blender Simulator/`. Przy zmianie istniejącego zachowania zaktualizuj odpowiedni opis.
- Po zmianie kodu uruchom `npm test` oraz `npm run build` i sprawdź zmieniony scenariusz na normalnej ścieżce użytkownika. Przy weryfikacji produkcyjnej bez potrzeby zostawienia paczki skieruj wyjście buildu do osobnego folderu tymczasowego przez `--outDir`. Do codziennego uruchamiania użyj `start.bat` lub `npm run dev`.
