# Comment Toxicity Checker

واجهة ويب (Flask + three.js) لمودل CommentToxicity.

## قبل التشغيل
ضع هذين الملفين بجانب `app.py` (نزّلتهما من Colab):

- `my_toxicity.keras`
- `vocab.json`

## تشغيل محلي
```
pip install -r requirements.txt
python app.py
```
ثم افتح http://127.0.0.1:5000

## النشر على Render
1. ارفع المجلد كله إلى GitHub (مع الملفين أعلاه).
2. في Render: New > Blueprint واختر المستودع (يقرأ `render.yaml` تلقائياً)،
   أو أنشئ Web Service يدوياً:
   - Build: `pip install -r requirements.txt`
   - Start: `gunicorn app:app --workers 1 --timeout 120`
   - Environment: `PYTHON_VERSION` = `3.12.3`
3. الخطة المجانية (512MB) قد لا تكفي لـ TensorFlow. إذا تعطل الخادم بسبب الذاكرة،
   استخدم خطة أكبر أو Hugging Face Spaces.
