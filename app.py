from flask import Flask, render_template, request

app = Flask(__name__)

questions = [
    {"q": "1. What is online proctoring?", "options": ["Monitoring exams", "Cooking", "Gaming", "None"], "ans": "Monitoring exams"},
    {"q": "2. Proctoring ensures?", "options": ["Fair exam", "Cheating", "Fun", "None"], "ans": "Fair exam"},
    {"q": "3. Which device is used for proctoring?", "options": ["Camera", "Mouse", "Speaker", "Printer"], "ans": "Camera"},
    {"q": "4. Face detection is used to?", "options": ["Track user", "Play music", "Cook food", "None"], "ans": "Track user"},
    {"q": "5. Multiple faces means?", "options": ["Cheating", "Normal", "Safe", "None"], "ans": "Cheating"},
    {"q": "6. Looking away indicates?", "options": ["Distraction", "Focus", "Sleep", "None"], "ans": "Distraction"},
    {"q": "7. AI helps in?", "options": ["Detection", "Cooking", "Driving", "None"], "ans": "Detection"},
    {"q": "8. Webcam is used for?", "options": ["Video", "Audio", "Storage", "None"], "ans": "Video"},
    {"q": "9. Warning system does?", "options": ["Alerts", "Sleep", "Dance", "None"], "ans": "Alerts"},
    {"q": "10. Exam auto submit when?", "options": ["Time up", "Start", "Pause", "None"], "ans": "Time up"},
    {"q": "11. Face not visible means?", "options": ["Suspicious", "Normal", "Safe", "None"], "ans": "Suspicious"},
    {"q": "12. Proctoring is used in?", "options": ["Online exams", "Sports", "Cooking", "None"], "ans": "Online exams"},
    {"q": "13. Browser camera requires?", "options": ["Permission", "Password", "Code", "None"], "ans": "Permission"},
    {"q": "14. Monitoring improves?", "options": ["Integrity", "Cheating", "Fun", "None"], "ans": "Integrity"},
    {"q": "15. Real-time detection means?", "options": ["Instant", "Slow", "Delayed", "None"], "ans": "Instant"},
    {"q": "16. AI proctoring replaces?", "options": ["Human invigilator", "Student", "Teacher", "None"], "ans": "Human invigilator"},
    {"q": "17. Log file stores?", "options": ["Events", "Food", "Music", "None"], "ans": "Events"},
    {"q": "18. Exam security is?", "options": ["Important", "Optional", "Useless", "None"], "ans": "Important"},
    {"q": "19. Camera ON ensures?", "options": ["Monitoring", "Gaming", "Music", "None"], "ans": "Monitoring"},
    {"q": "20. Cheating detection is?", "options": ["Essential", "Optional", "Useless", "None"], "ans": "Essential"}
]

@app.route('/')
def home():
    return render_template("index.html")

@app.route('/exam', methods=['POST'])
def exam():
    name = request.form['name']
    return render_template("exam.html", questions=questions, name=name)

@app.route('/submit', methods=['POST'])
def submit():
    score = 0
    for i, q in enumerate(questions):
        if request.form.get(f"q{i}") == q["ans"]:
            score += 1
    return render_template("result.html", score=score, total=len(questions))

if __name__ == "__main__":
    app.run(debug=True)
