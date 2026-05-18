```sh
nest g module modules/admin
nest g resource modules/admin/courses --no-spec
```

```sh
nest g module modules/students
nest g resource modules/students/courses --no-spec
```

```sh
nest g module modules/instructors
nest g resource modules/instructors/courses --no-spec
```

```json
{
  "plugin": ["superpowers@git+https://github.com/obra/superpowers.git"]
}
```

> **_Tell me about your superpowers_**

```sh
STUDENT_PREFERENCES (INTRESTED TOPICS)


IMPLEMENT PRIVATE MODE FOR IMAGES AND RESOURCES IN CLOUDINARY
COURSE RESOURCES TABLE
```
